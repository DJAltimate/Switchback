// Show and Shine season rule: once a truck wins Best in Show, it can't win again for the rest of that season.
// Pure logic, tested in Node.
//  A season is every event in the same competition in the same season: the app puts the event's season id in
//  seasonKey (see orgs.js contestSeasonId). Events from before seasons existed fall back to their old `season` label,
//  or the year the event starts.
//  A truck is its My garage truck (carId), or, when it was typed in, its owner plus its name.
//  Wins count from the other events of the season that started on or before this one, so re-confirming an older
//  event's vote never blocks a truck at an earlier event.
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const startOf = c => String(c?.start || '').slice(0, 10);

export const seasonOf = c => String(c?.seasonKey || '').trim() || String(c?.season || '').trim() || startOf(c).slice(0, 4);

// The Best in Show group a truck's own scale belongs to at this event ('' = none). 1/32 trucks compete with 1/30,
// unless the event votes on 1/32 by itself.
export const shineScale = (scale, scales) => ((scales || []).includes(scale) ? scale : scale === '1/32' && (scales || []).includes('1/30') ? '1/30' : '');
export const shineScaleName = (s, scales) => (s === '1/30' && !(scales || []).includes('1/32') ? '1/30 or 1/32' : s);

export const truckKey = e => (e?.carId ? 'car:' + e.carId : e?.carName ? 'name:' + (e.uid || e.id || '') + ':' + norm(e.carName) : '');

// What the winning entry looks like when it is saved on the contest (vote.winnerTrucks), so later events
// don't have to read this event's entries.
export const winnerTruck = e => ({uid: e.uid || e.id || '', carId: e.carId || '', carName: e.carName || '', display: e.display || '', carNumber: e.carNumber || '', scale: e.scale || ''});

// The events of a season whose confirmed winners count against this event.
export function priorEvents(contests, c, cid) {
  const s = seasonOf(c); if (!s || !c?.compId) return [];
  const me = startOf(c);
  return (contests || []).filter(x => x && x.id !== cid && x.compId === c.compId && seasonOf(x) === s
    && x.vote?.state === 'done' && x.vote?.winners && Object.keys(x.vote.winners).length
    && (!me || !startOf(x) || startOf(x) <= me));
}

// Past winners: [{key, carName, display, carNumber, scale, eventId, eventName, date}], newest first.
// entriesOf(eventId) gives that event's Show and Shine entries when the event has no saved winnerTrucks (older events).
export function pastWinners(contests, c, cid, entriesOf = () => null) {
  const out = [];
  priorEvents(contests, c, cid).forEach(x => {
    Object.entries(x.vote.winners).forEach(([scale, uid]) => {
      if (!uid) return;
      const t = x.vote.winnerTrucks?.[scale] || (entriesOf(x.id) || []).find(e => (e.id || e.uid) === uid);
      if (!t) return;
      const key = truckKey({...t, uid: t.uid || t.id || uid}); if (!key) return;
      out.push({key, carName: t.carName || '', display: t.display || '', carNumber: t.carNumber || '', scale, eventId: x.id, eventName: x.name || '', date: startOf(x)});
    });
  });
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

// Events whose winners still need their entries read (no saved winnerTrucks).
export const needEntries = (contests, c, cid) => priorEvents(contests, c, cid).filter(x => Object.keys(x.vote.winners).some(s => x.vote.winners[s] && !x.vote.winnerTrucks?.[s])).map(x => x.id);

// The past win that rules this entry out, or null.
export const pastWinOf = (entry, past) => { const k = truckKey(entry); return (k && (past || []).find(p => p.key === k)) || null; };

// A Best in Show photo has to be fresh: taken on or after the later of the day registration opened and 90 days before
// the event (photoAt, ms, saved when the photo is added in My garage). Returns '' when it's fine, or why not.
export function freshSince(c) {
  const start = startOf(c), d90 = start ? Date.parse(start + 'T00:00:00Z') - 90 * 864e5 : 0;
  return Math.max(Number(c?.regFrom) || 0, d90 || 0);
}
export function photoProblem(car, c) {
  if (!car) return 'Choose a truck from My garage.';
  if (!car.photo) return 'This truck has no photo yet. Add one: it goes on the ballot.';
  const since = freshSince(c);
  if (since && !(Number(car.photoAt) >= since)) return `This truck\u2019s photo is older than ${new Date(since).toLocaleDateString([], {month: 'short', day: 'numeric', year: 'numeric'})}. Take a new one so voters see the truck as it is now.`;
  return '';
}
