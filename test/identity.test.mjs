// Judges signed in with Google: the app must go by who they are, not by the Google account's display name.
import {chosenName, makeIdentity, normEmail} from '../public/lib/identity.js';
import {planSchedule} from '../public/lib/schedule.js';
import assert from 'node:assert/strict';

// The name a judge shows under: My garage, then registration, then Google, then the email.
assert.equal(chosenName({profile: {first: 'Chris', last: 'Hall'}, entry: {name: 'Christopher Hall'}, authName: 'CJ Gamer'}), 'Chris Hall');
assert.equal(chosenName({profile: {first: '', last: ''}, entry: {name: 'Christopher Hall'}, authName: 'CJ Gamer'}), 'Christopher Hall');
assert.equal(chosenName({authName: '  Mom  Smith '}), 'Mom Smith');
assert.equal(chosenName({email: 'chall@example.com'}), 'chall');
assert.equal(chosenName({}), 'Judge');
assert.equal(normEmail(' A@B.com '), 'a@b.com');

// A judge who registered by email code (account E1) but judges on a Google account (G1) with the same address.
const entries = [
  {id: 'E1', name: 'Christopher Hall', email: 'Chris@Example.com'},
  {id: 'E2', name: 'Dana Hall', email: 'dana@example.com'},
  {id: 'E3', name: 'Bo Jones', email: 'bo@example.com'},
  {id: 'W1', name: 'Walk In', email: ''}];
const judges = [{id: 'G1', name: 'CJ Gamer', email: 'chris@example.com'}, {id: 'G2', name: 'Kim Lee', email: 'kim@example.com'}, {id: 'G3', name: 'No Mail', email: ''}];
const id = makeIdentity({entries, judges, seats: [{id: 'c1', lead: {uid: 'G1', name: 'CJ Gamer'}}]});
assert.equal(id.entryOf('G1').id, 'E1', 'linked to the registration by email, case-insensitive');
assert.equal(id.nameOf('G1'), 'Christopher Hall', 'rules use the registered name, not the Google name');
assert.equal(id.nameOf('G2'), 'Kim Lee', 'no registration: the judge doc name');
assert.equal(id.personKey('G1'), 'E1');
assert.ok(id.samePerson('G1', 'E1'));
assert.ok(!id.samePerson('G2', 'E1'));
assert.ok(!id.samePerson('G3', 'W1'), 'blank emails never match');
assert.ok(!id.samePerson('', ''));
assert.equal(makeIdentity({entries, me: {uid: 'G9', email: 'BO@example.com'}}).nameOf('G9'), 'Bo Jones', 'signed-in user linked by their own email');

// The schedule never gives G1 their own run (E1) or family (Dana Hall), even though the Google name says "CJ Gamer".
const M = 60e3, now = 1e9, R = (rid, uid, seq) => ({id: rid, uid, courseId: 'c1', classId: 'k1', state: 'waiting', present: true, seq, display: uid});
const plan = planSchedule({now, courses: [{id: 'c1'}], cycle: {c1: 6 * M}, runs: [R('r1', 'E1', 1), R('r2', 'E2', 2), R('r3', 'E3', 3)],
  nameOf: id.nameOf, personOf: id.personKey, onDuty: ['G1', 'G2'], seats: {c1: ['G1']}});
const judgeOf = rid => plan.rows.find(r => r.id === rid).judges[0];
assert.equal(judgeOf('r1'), 'G2', 'own run (other account) goes to another judge');
assert.equal(judgeOf('r2'), 'G2', 'family by registered last name goes to another judge');
// Without the identity link the old behaviour gave G1 their own run: guard against going back to it.
const old = planSchedule({now, courses: [{id: 'c1'}], cycle: {c1: 6 * M}, runs: [R('r1', 'E1', 1)], nameOf: u => judges.find(j => j.id === u)?.name || entries.find(e => e.id === u)?.name, onDuty: ['G1'], seats: {c1: ['G1']}});
assert.equal(old.rows[0].judges[0], 'G1');
console.log('identity tests passed');
