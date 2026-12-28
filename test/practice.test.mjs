// Practice events (public/lib/practice.js, src/practice.js): what is copied, what is kept apart, and what starting over clears.
import assert from 'node:assert/strict';
import {liveOnly, practiceDoc, keepPractice, practiceEnd, practiceOver, practiceName, practiceTitle, practicePrize, clearedByReset, madeUp} from '../public/lib/practice.js';
import {regState, regFields, liveWins, localMs, inLiveHours} from '../public/lib/regwindow.js';
import {holdUntil} from '../public/lib/resultsmail.js';
import {matchClass} from '../public/lib/runmatch.js';
import {practiceTick, onPractice} from '../src/practice.js';
import {winnerEmail} from '../src/prizenotify.js';

const tz = 'America/Chicago', real = {id: 'jan', name: 'January Rumble', compId: 'mrr', published: true, tz, start: '2027-01-09', end: '2027-01-09', dayStart: '09:00', dayEnd: '17:00', regMode: 'auto', regNew: true, seasonId: 's1', seriesId: 'w', countsSeason: true,
  classes: [{id: 'a', limit: 5}, {id: 'b'}, {id: 'c'}], courses: [{id: 'c1', map: {gates: 3}}], gateScoring: true, timeoutRule: 'dnf', dnfScore: 230, prizeFinal: {a: true}, recap: {x: 1}, vote: {state: 'open'}, liveWins: [1, 2]};
const midnight = localMs('2027-01-09', '00:00', tz), jan2 = localMs('2027-01-02', '10:00', tz);
const p = practiceDoc(real, {name: 'January Rumble', day: '2027-01-02', of: 'jan', uid: 'u'});

// The setup comes along; history, season and publishing don't.
assert.deepEqual([p.classes, p.courses, p.gateScoring, p.timeoutRule, p.dnfScore, p.regNew, p.dayStart, p.compId], [real.classes, real.courses, true, 'dnf', 230, true, '09:00', 'mrr']);
for (const k of ['id', 'seasonId', 'seriesId', 'prizeFinal', 'recap', 'vote', 'liveWins']) assert.ok(!(k in p), k + ' was copied');
assert.deepEqual([p.name, p.published, p.countsSeason, p.regMode, p.start], ['PRACTICE: January Rumble', false, false, 'open', '2027-01-02']);

// Stops as the real contest day begins, whatever its own days say.
assert.equal(p.practice.end, midnight); assert.equal(p.practice.del, midnight + 30 * 864e5);
assert.equal(regFields({...p, end: '2027-01-20'}).regUntil, midnight);
assert.ok(regState({...p, ...regFields(p)}, jan2).open); assert.ok(!regState({...p, ...regFields(p)}, midnight).open);
assert.ok(!practiceOver(p, midnight - 1) && practiceOver(p, midnight)); assert.ok(!practiceOver(real, midnight + 1e12));
assert.equal(practiceEnd({tz}, '2027-01-02'), localMs('2027-01-10', '00:00', tz), 'no date on the real event: a week later');

// Setup can't turn it into a live event.
const k = keepPractice({...p, name: 'Jan', published: true, countsSeason: true, seasonId: 's1', regMode: 'auto'});
assert.deepEqual([k.name, k.published, k.countsSeason, k.seasonId, k.regMode], ['PRACTICE: Jan', false, false, undefined, 'open']);
assert.equal(keepPractice(real), real); assert.ok(real.published);
assert.equal(practiceName('Practice night'), 'Practice night');

// Kept out of lists; alerts at any hour; results emails right away; real events unchanged.
assert.deepEqual(liveOnly([real, {...p, id: 'x'}]).map(c => c.id), ['jan']);
assert.equal(liveWins(p), null); assert.ok(inLiveHours(p, jan2)); assert.equal(liveWins(real).length, 2);
assert.equal(holdUntil(p, jan2), 0); assert.ok(holdUntil(real, localMs('2027-01-09', '15:00', tz)) > 0);
assert.equal(practiceTitle(p, 'You\u2019re up!'), 'PRACTICE: You\u2019re up!'); assert.equal(practiceTitle(real, 'x'), 'x');
const mail = c => winnerEmail(c, {name: 'A B'}, [{id: 'p', title: 'Trophy', award: {type: 'place', classId: 'a', place: 1}}], {}, 'https://x');
assert.match(mail(p), /This is a PRACTICE event/); assert.doesNotMatch(mail(real), /PRACTICE/);

assert.deepEqual(practicePrize({id: 'z', title: 'Tires', sponsor: 'Acme', sponsorId: 's', inventoryId: 'i', winner: {}, handoff: 'picked', stockTaken: true, make: {needed: true}}), {title: 'Tires', sponsor: 'Acme'});
assert.deepEqual(clearedByReset(['entries/a', 'runs/r', 'scores/r', 'audit/1', 'private/judging', 'private/invite', 'private/results', 'invited/u', 'judges/j', 'prizes/p', 'push/u', 'live/state', 'results/a']),
  ['entries/a', 'runs/r', 'scores/r', 'audit/1', 'private/results', 'live/state', 'results/a']);

// Made-up drivers: every entry has a slot, one in four brings a child, nobody has an email, names differ.
{ const l = madeUp(30, real.classes, {id: i => 'walk-' + String(i).padStart(4, 'a')});
  assert.equal(l.length, 30); assert.equal(new Set(l.map(x => x.entry.name)).size, 30); assert.ok(l.every(x => x.entry.email === '' && /^walk-[a-z0-9]{4,16}$/.test(x.id)));
  assert.equal(l.filter(x => x.entry.young === 1).length, 7);
  for (const x of l) for (const [c, n] of Object.entries(x.entry.counts)) assert.equal(matchClass({...x.entry, id: x.id}, c, []).slots.length, n);
  assert.ok(real.classes.every(c => l.some(x => x.entry.counts[c.id])));
  assert.ok(!l.slice(0, 5).some(x => madeUp(5, real.classes, {from: 5, id: String}).some(y => y.entry.name === x.entry.name)));
  assert.deepEqual(madeUp(3, [], {id: String}), []); }

// Server: only admins, only practice events; the closing time follows the real event; deleted after 30 days.
{ const env = {FIREBASE_PROJECT_ID: 'p', GOOGLE_SA_KEY: '{}'}, post = b => onPractice({request: new Request('https://x/api/practice', {method: 'POST', body: JSON.stringify(b)}), env});
  assert.equal((await post({cid: 'x', action: 'nuke', idToken: 't'})).status, 400);
  const was = globalThis.fetch; globalThis.fetch = async () => new Response('{}', {status: 403});
  assert.equal((await post({cid: 'x', action: 'delete', idToken: 'a.' + btoa('{"user_id":"u1"}') + '.c'})).status, 403); globalThis.fetch = was;
  assert.deepEqual(await practiceTick({}, jan2, {left: 40}, [real, {...p, id: 'x'}]), {deleted: [], moved: []}, 'nothing to do, nothing asked'); }
console.log('practice: ok');
