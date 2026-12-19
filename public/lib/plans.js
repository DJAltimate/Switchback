// Plans for organizers, ready for paid tiers later. Nothing is charged yet: every competition is on the free
// "beta" plan with no limits. Limits are data, so tiers and prices can change without code changes.
//
// plans/{compId} (admin writes; organizers read): {tier, kind: 'beta'|'oneoff'|'sub'|'custom', status: 'active'|'lapsed',
//   limits: {drivers, events, courses, days} (0 or missing = no limit), features: {}, eventsLeft (one-off credits),
//   renewsAt, founding, joinedAt, note}
// config/tiers (admin writes; anyone signed in reads): {list: [{id, name, limits, features, note}]}
// Lapsed never deletes anything: results stay public and only new events are blocked.

export const LIMIT_KEYS = [
  {id: 'drivers', label: 'Drivers per event'},
  {id: 'events', label: 'Events per year'},
  {id: 'courses', label: 'Courses per event'},
  {id: 'days', label: 'Days per event'}
];
export const DEFAULT_TIERS = [
  {id: 'beta', name: 'Beta (free)', limits: {}, note: 'Everyone during testing. No limits.'},
  {id: 'club', name: 'Club', limits: {drivers: 60, events: 12, courses: 2, days: 1}, note: 'Regular local events.'},
  {id: 'regional', name: 'Regional', limits: {drivers: 150, events: 6, courses: 4, days: 2}, note: 'Bigger series and multi-day events.'},
  {id: 'major', name: 'Major event', limits: {drivers: 0, events: 2, courses: 0, days: 4}, note: 'Large annual events. Custom pricing.'}
];
export const betaPlan = (now = Date.now()) => ({tier: 'beta', kind: 'beta', status: 'active', limits: {}, features: {}, founding: true, joinedAt: now});
export const tierById = (tiers, id) => (tiers?.length ? tiers : DEFAULT_TIERS).find(t => t.id === id) || null;
// A plan's limits: its own numbers win over its tier's.
export function limitsOf(plan, tiers) {
  const t = tierById(tiers, plan?.tier);
  return {...(t?.limits || {}), ...(plan?.limits || {})};
}

// Can this competition add another event? Missing plan = beta (allowed). events: its existing events.
export function canAddEvent(plan, tiers, events = [], now = Date.now()) {
  if (!plan) return {ok: true};
  if (plan.status === 'lapsed') return {ok: false, why: 'This competition\u2019s plan has lapsed. Its results stay up, but new events need the plan renewed.'};
  if (plan.kind === 'oneoff' && !(Number(plan.eventsLeft) > 0)) return {ok: false, why: 'This one-off plan\u2019s event has been used. Buy another event or switch to a subscription.'};
  const max = Number(limitsOf(plan, tiers).events) || 0;
  if (max) {
    const yearAgo = now - 365 * 864e5, recent = events.filter(e => (Number(e.ts) || 0) >= yearAgo).length;
    if (recent >= max) return {ok: false, why: `This plan allows ${max} event${max === 1 ? '' : 's'} a year.`};
  }
  return {ok: true};
}

// How big an event is. Drivers = people driving (a registrant with their own classes, plus each youth driver with one).
export function eventUsage(entries = []) {
  let registrations = 0, drivers = 0, classEntries = 0, checkedIn = 0;
  for (const e of entries) {
    if (!e || e.withdrawn) continue;
    registrations++;
    const counts = Object.values(e.counts || {}).reduce((a, n) => a + (Number(n) || 0), 0);
    classEntries += counts;
    let people;
    if (e.self || e.kidCounts) {
      const own = Object.values(e.self || {}).some(n => Number(n) > 0) ? 1 : 0;
      const kids = new Set(); Object.values(e.kidCounts || {}).forEach(l => (l || []).forEach((n, j) => { if (Number(n) > 0) kids.add(j); }));
      people = own + kids.size;
    } else people = counts ? Math.min(counts, (e.adult ? 1 : 0) + (Number(e.young) || 0)) || 1 : 0;
    drivers += people;
    if (e.present) checkedIn += people;
  }
  return {registrations, drivers, classEntries, checkedIn};
}

// Soft limit: never blocks anyone. 'over' past the limit, 'near' from 80%.
export function usageLevel(used, limit) {
  if (!limit) return {level: 'ok', pct: 0};
  const pct = Math.round(used / limit * 100);
  return {level: used > limit ? 'over' : pct >= 80 ? 'near' : 'ok', pct};
}
