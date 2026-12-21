// The judge roster: one status, color and short note per judge. Pure logic, so it can be tested in Node.
//   green 'seat'     in a judge seat now
//   orange 'soon'    their own run (or their youth driver's) is running, at the line or on deck; shown even while seated
//   yellow 'standby' on duty, not seated
//   red 'off'        off duty, or on a break and out of the seat; wins over everything, since they can't be used
export const ROSTER = [
  {key: 'seat', label: 'In a seat'}, {key: 'soon', label: 'About to compete'},
  {key: 'standby', label: 'Standby'}, {key: 'off', label: 'Off duty'}];

const RUN = {running: 'driving now', called: 'at the line', deck: 'on deck'}, YOUTH = {running: 'youth driver running', called: 'youth driver at the line', deck: 'youth driver on deck'};

// The most urgent run of one person. courses = deriveQueue().courses; same(uid) says whether a run's account is theirs.
export function nextRun(courses, same) {
  const all = Object.values(courses || {});
  for (const [when, pick] of [['running', o => [o.running]], ['called', o => [o.called]], ['deck', o => o.onDeck || []]]) {
    const r = all.flatMap(pick).find(r => r && same(r.uid));
    if (r) return {when, youth: r.kid != null};
  }
  return null;
}

// seat: where they sit ("Lead, Course A") or ''; assigned: a course they were added to without a seat, or ''.
export function judgeStatus({off = false, onBreak = false, seat = '', assigned = '', run = null}) {
  const drive = run ? (run.youth ? YOUTH : RUN)[run.when] : '', note = (...x) => x.filter(Boolean).join(' · ');
  if (off) return {key: 'off', note: note('off duty', seat && `still in seat: ${seat}`, drive)};
  if (onBreak && !seat) return {key: 'off', note: note('on a break', drive)};
  if (run) return {key: 'soon', note: note(drive, seat, onBreak && 'wants a break')};
  if (seat) return {key: 'seat', note: note(seat, onBreak && 'wants a break')};
  return {key: 'standby', note: assigned ? `standby, ${assigned}` : 'standby'};
}

// Seated judges first, then those about to compete, standby, off duty; by name inside each group.
export const sortRoster = list => [...list].sort((a, b) => ROSTER.findIndex(x => x.key === a.key) - ROSTER.findIndex(x => x.key === b.key) || String(a.name).localeCompare(String(b.name)));
