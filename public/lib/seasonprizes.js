// Season and series prizes (optional: season.prizes / series.prizes). Each prize is seasonPrizes/{id} =
// {compId, seasonId, scope ('season' or a series id), cls (class name, or 'All-around'), place 1-3, title, kind,
//  value, sponsor, given: {driver, name, at} | null, ts}. A placement can be held for review: season.prizeHold
// {"scope|cls|place": true}. Winners come from the standings: eligible drivers only, in rank order.
export const holdKey = (scope, cls, place) => `${scope}|${cls}|${place}`;

// Who is in prize places 1 to 3 among eligible drivers. Drivers sharing a rank share the spot ({tie: rows}) and
// push the next ones down, like event prizes. A decided title tie settles 1st: co-champions share it, a run-off
// winner takes it and the others in the tie move to 2nd and below.
export function prizePlaces(rows, dec) {
  let left = (rows || []).filter(r => r.eligible).slice().sort((a, b) => a.rank - b.rank);
  const out = {}; let place = 1;
  if (dec && left.length && left[1]?.rank === left[0].rank) {
    const g = left.filter(r => r.rank === left[0].rank);
    if (dec.how === 'co') { out[1] = {rows: g, co: true}; place = 1 + g.length; left = left.slice(g.length); }
    else if (g.some(r => r.driver === dec.winner)) { out[1] = {rows: [g.find(r => r.driver === dec.winner)]}; place = 2; left = left.filter(r => r.driver !== dec.winner); }
  }
  let i = 0;
  while (i < left.length && place <= 3) {
    const g = left.filter(r => r.rank === left[i].rank);
    for (let k = 0; k < g.length && place + k <= 3; k++) out[place + k] = g.length === 1 ? {rows: g} : {tie: g};
    place += g.length; i += g.length;
  }
  return out;
}
// The prize record from the organizer's form, or an error message.
export function seasonPrizeRecord(f) {
  const title = String(f?.title || '').trim().slice(0, 80); if (!title) return 'Give the prize a name.';
  const place = Number(f.place); if (![1, 2, 3].includes(place)) return 'Pick 1st, 2nd or 3rd.';
  return {compId: String(f.compId || ''), seasonId: String(f.seasonId || ''), scope: String(f.scope || 'season').slice(0, 40), cls: String(f.cls || '').slice(0, 60), place,
    title, kind: String(f.kind || 'trophy').slice(0, 20), value: Math.max(0, Math.min(100000, Number(f.value) || 0)), sponsor: String(f.sponsor || '').trim().slice(0, 60), given: null, ts: Date.now()};
}
