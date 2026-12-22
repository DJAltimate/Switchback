// Who can do what. Pure logic shared by the app and its tests; firestore.rules enforces the same thing on the server.
//
// Ladder: admin (everything, every competition; set by hand in Firebase) > organizer (owns one competition) >
// moderator (contest-day helper, with only the jobs an organizer switches on). Judges are separate: anyone who
// types an event's PIN can judge it.
//
// Team records live in members/{email}__{compId}: {email, compId, role: 'organizer'|'moderator', perms: [...],
// events: [] (empty = every event in the competition), until: 0 (ms; 0 = no end), name, addedBy, at}.
// Only admins create or change organizer records; organizers manage moderator records.

export const ROLES = ['organizer', 'moderator'];

// Every job a moderator can be given. `risky` jobs start off and are tagged "sensitive" on screen.
// Keep the ids in step with firestore.rules (modCan / modRunOk) and test/rules.
export const PERM_GROUPS = [
  ['Check-in', [
    {id: 'present', label: 'Mark drivers present', desc: 'Tick drivers in as they arrive.'},
    {id: 'tech', label: 'Tech check', desc: 'Pass or fail trucks at the tech table.'},
    {id: 'pay', label: 'Take payments', desc: 'Record cash, PayPal, Zelle, Venmo or Cash App, including split payments and donations.'},
    {id: 'undopay', label: 'Undo or change payments', desc: 'Fix a payment entered by mistake. Always logged.', risky: true},
    {id: 'free', label: 'Give free entries', desc: 'Waive a class for volunteer judges and setup crew.', risky: true},
    {id: 'walkin', label: 'Walk-ups and entry edits', desc: 'Add walk-up drivers, change classes, trucks and youth names on the day.'}
  ]],
  ['Running the contest', [
    {id: 'judges', label: 'Assign judges', desc: 'Seat lead and second judges, cover breaks, see the judge PIN and clear PIN lockouts.'},
    {id: 'order', label: 'Manage run order', desc: 'Drag the queue, hold or skip a driver, mark no-shows.'},
    {id: 'calls', label: 'Call drivers', desc: 'Start runs from the on-deck list and send \u201cyou\u2019re up\u201d alerts.'}
  ]],
  ['Scoring', [
    {id: 'editscore', label: 'Edit submitted scores', desc: 'Change a finished run. A reason is required and the old score is kept.', risky: true},
    {id: 'disputes', label: 'Handle disputes', desc: 'See and settle driver disputes.'}
  ]],
  ['Awards and extras', [
    {id: 'vote', label: 'Run Show & Shine voting', desc: 'Open and close Best in Show voting.'},
    {id: 'prizes', label: 'Hand out prizes', desc: 'Mark prizes given and draw raffle winners.'},
    {id: 'prizephotos', label: 'Approve sponsor photos', desc: 'Approve or decline the product/prize photos sponsors send. Approved photos are public.', risky: true},
    {id: 'announce', label: 'Send announcements', desc: 'Push an alert to every registered driver.', risky: true}
  ]],
  ['Event setup and standings', [
    {id: 'setup', label: 'Event setup', desc: 'Switch an event\u2019s classes on or off, and pick its season and series and whether it counts toward standings. Nothing else in Setup.'},
    {id: 'ties', label: 'Decide standings ties', desc: 'Settle a tie for a season or series title: run-off winner or co-champions. Only for moderators of every event (no event limit).', risky: true}
  ]],
  ['What they can see', [
    {id: 'money', label: 'Money totals', desc: 'Payment totals and the end-of-day cash report.', risky: true},
    {id: 'contacts', label: 'Driver contact details', desc: 'Driver emails. Off means names only.', risky: true}
  ]]
];
export const PERMS = PERM_GROUPS.flatMap(g => g[1]);
export const PERM_IDS = PERMS.map(p => p.id);
export const permLabel = id => PERMS.find(p => p.id === id)?.label || id;

export const PRESETS = [
  {id: 'checkin', label: 'Check-in desk', perms: ['present', 'tech', 'pay', 'walkin']},
  {id: 'marshal', label: 'Course marshal', perms: ['judges', 'order', 'calls']},
  {id: 'headjudge', label: 'Head judge', perms: ['judges', 'order', 'calls', 'editscore', 'disputes']}
];
export const presetOf = perms => PRESETS.find(p => p.perms.length === perms.length && p.perms.every(x => perms.includes(x)))?.id || '';

export const memberId = (email, compId) => String(email || '').trim().toLowerCase() + '__' + compId;
export const validEmail = s => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(s || '').trim());

// A clean moderator/organizer record from a form, or a string saying what's wrong.
export function memberRecord({email, compId, role, perms = [], events = [], until = 0, name = '', addedBy = ''}, now = Date.now()) {
  email = String(email || '').trim().toLowerCase();
  if (!validEmail(email)) return 'Enter a valid email.';
  if (!compId) return 'No competition.';
  if (!ROLES.includes(role)) return 'Unknown role.';
  return {email, compId, role, perms: role === 'moderator' ? [...new Set(perms.filter(p => PERM_IDS.includes(p)))] : [],
    events: role === 'moderator' ? [...new Set(events.filter(Boolean))].slice(0, 20) : [], until: role === 'moderator' ? Math.max(0, Number(until) || 0) : 0,
    name: String(name || '').trim().slice(0, 60), addedBy: String(addedBy || '').slice(0, 120), at: now};
}

// Is this moderator record in force for this event right now?
export function modActive(m, cid, now = Date.now()) {
  if (!m || m.role !== 'moderator') return false;
  if (m.until && now >= m.until) return false;
  return !m.events?.length || m.events.includes(cid);
}

// The single question every screen asks. user: {admin, email, verified}; members: this user's team records;
// contest: {id, compId}. Organizers and admins can do everything in their competitions.
export function roleAt(user, members, contest, now = Date.now()) {
  if (!user) return 'visitor';
  if (user.admin) return 'admin';
  if (!contest?.compId || user.verified === false) return 'none';
  const m = (members || []).find(x => x.compId === contest.compId);
  if (m?.role === 'organizer') return 'organizer';
  if (modActive(m, contest.id, now)) return 'moderator';
  return 'none';
}
export function can(user, members, contest, perm, now = Date.now()) {
  const r = roleAt(user, members, contest, now);
  if (r === 'admin' || r === 'organizer') return true;
  if (r !== 'moderator') return false;
  const m = members.find(x => x.compId === contest.compId);
  return Array.isArray(perm) ? perm.some(p => m.perms?.includes(p)) : !!m.perms?.includes(perm);
}
export const isOrganizer = (user, members, compId) => !!user?.admin || (user?.verified !== false && (members || []).some(m => m.compId === compId && m.role === 'organizer'));

// "Access ends" choices: when the last day of the chosen events ends, or never.
// days: list of 'YYYY-MM-DD' event days; returns ms of the following midnight (local), or 0.
export function untilAfter(days) {
  const last = (days || []).filter(Boolean).sort().pop(); if (!last) return 0;
  const [y, m, d] = last.split('-').map(Number); return new Date(y, m - 1, d + 1, 3, 0, 0).getTime();
}
