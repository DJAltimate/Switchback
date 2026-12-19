import {roleAt, can, modActive, memberRecord, memberId, isOrganizer, presetOf, PERM_IDS, PRESETS, untilAfter} from '../public/lib/roles.js';
import {canAddEvent, eventUsage, usageLevel, limitsOf, betaPlan} from '../public/lib/plans.js';
import assert from 'node:assert/strict';
const now = 1_800_000_000_000, ev = {id: 'e1', compId: 'mrr'}, other = {id: 'e2', compId: 'mrr'}, elsewhere = {id: 'x', compId: 'other'};
const u = {uid: 'u', email: 'a@b.co', verified: true};
const org = {compId: 'mrr', role: 'organizer', perms: []};
const mod = {compId: 'mrr', role: 'moderator', perms: ['present', 'pay'], events: [], until: 0};
// Ladder
assert.equal(roleAt(null, [], ev), 'visitor');
assert.equal(roleAt({...u, admin: true}, [], elsewhere), 'admin');
assert.equal(roleAt(u, [org], ev), 'organizer');
assert.equal(roleAt(u, [org], elsewhere), 'none', 'organizer of one competition only');
assert.equal(roleAt(u, [mod], ev, now), 'moderator');
assert.equal(roleAt({...u, verified: false}, [org], ev), 'none', 'unverified email counts for nothing');
// Moderator switches
assert.ok(can(u, [mod], ev, 'pay', now)); assert.ok(!can(u, [mod], ev, 'editscore', now));
assert.ok(can(u, [mod], ev, ['editscore', 'present'], now), 'any of a list');
assert.ok(can(u, [org], ev, 'editscore'), 'organizers can do everything');
assert.ok(!can(u, [], ev, 'present'));
// Event scope and expiry
const scoped = {...mod, events: ['e1'], until: now + 1000};
assert.ok(modActive(scoped, 'e1', now)); assert.ok(!modActive(scoped, 'e2', now), 'other event');
assert.ok(!modActive(scoped, 'e1', now + 1000), 'expired');
assert.equal(roleAt(u, [scoped], other, now), 'none');
// Records
assert.equal(memberId(' A@B.co ', 'mrr'), 'a@b.co__mrr');
assert.equal(typeof memberRecord({email: 'nope', compId: 'mrr', role: 'moderator'}), 'string');
const r = memberRecord({email: 'X@Y.com', compId: 'mrr', role: 'moderator', perms: ['pay', 'pay', 'bogus'], events: ['e1']}, now);
assert.deepEqual(r.perms, ['pay']); assert.equal(r.email, 'x@y.com'); assert.deepEqual(r.events, ['e1']);
assert.deepEqual(memberRecord({email: 'x@y.com', compId: 'mrr', role: 'organizer', perms: ['pay'], events: ['e1']}, now).perms, [], 'organizers carry no switches');
assert.ok(isOrganizer(u, [org], 'mrr')); assert.ok(!isOrganizer(u, [mod], 'mrr'));
// Presets only use real switches
PRESETS.forEach(p => p.perms.forEach(x => assert.ok(PERM_IDS.includes(x), x)));
assert.equal(presetOf(['tech', 'present', 'walkin', 'pay']), 'checkin'); assert.equal(presetOf(['pay']), '');
assert.equal(new Date(untilAfter(['2026-12-05', '2026-12-06'])).getDate(), 7); assert.equal(untilAfter([]), 0);

// Plans
assert.ok(canAddEvent(null, null, []).ok, 'no plan = beta');
assert.ok(canAddEvent(betaPlan(now), null, Array(50).fill({ts: now})).ok, 'beta has no limits');
assert.ok(!canAddEvent({status: 'lapsed'}, null, []).ok);
assert.ok(!canAddEvent({kind: 'oneoff', status: 'active', eventsLeft: 0}, null, []).ok);
assert.ok(canAddEvent({kind: 'oneoff', status: 'active', eventsLeft: 1}, null, []).ok);
const club = {tier: 'club', kind: 'sub', status: 'active'};
assert.equal(limitsOf(club).events, 12); assert.equal(limitsOf({...club, limits: {events: 20}}).events, 20, 'custom numbers win');
assert.ok(!canAddEvent(club, null, Array(12).fill({ts: now}), now).ok);
assert.ok(canAddEvent(club, null, Array(12).fill({ts: now - 400 * 864e5}), now).ok, 'only the last year counts');
const usage = eventUsage([
  {counts: {k1: 1}, adult: true, present: true},                                          // one adult
  {self: {k1: 1}, kidCounts: {k1: [1, 0], k2: [0, 2]}, counts: {k1: 2, k2: 2}},           // parent + 2 kids
  {self: {}, kidCounts: {k1: [1]}, counts: {k1: 1}},                                       // parent not driving + 1 kid
  {counts: {k1: 1}, adult: true, withdrawn: true},                                         // withdrew: not counted
  {counts: {}, adult: true}                                                                // registered, no classes
]);
assert.deepEqual(usage, {registrations: 4, drivers: 5, classEntries: 6, checkedIn: 1});
assert.equal(usageLevel(40, 50).level, 'near'); assert.equal(usageLevel(51, 50).level, 'over'); assert.equal(usageLevel(10, 0).level, 'ok');
console.log('roles ok');
