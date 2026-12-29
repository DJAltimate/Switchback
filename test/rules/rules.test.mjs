// Firestore security rules tests. Runs against the Firestore emulator:
//   npm ci --prefix test/rules
//   npx --prefix test/rules firebase emulators:exec --only firestore --project demo-switchback "node --test test/rules/"
// (or `npm test` inside test/rules). Needs Java for the emulator.
//
// A test marked { todo: 'FINDING ...' } describes safer behavior the rules don't enforce yet. It is reported but doesn't
// fail the run; flip it to a normal test once the rule is tightened.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, getDocs, serverTimestamp, Timestamp, writeBatch, runTransaction, query, where } from 'firebase/firestore';

const here = dirname(fileURLToPath(import.meta.url));
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
let env;

const NOW = Date.now();
const PIN = '4821';
const ALL_PERMS = ['present', 'tech', 'pay', 'undopay', 'free', 'walkin', 'judges', 'order', 'calls', 'editscore', 'disputes', 'vote', 'prizes', 'announce', 'money', 'contacts', 'setup', 'ties', 'prizephotos'];
const users = {
  admin: { uid: 'admin1', email: 'admin@example.com' },
  mod: { uid: 'mod1', email: 'mod@example.com' },
  otherMod: { uid: 'mod2', email: 'othermod@example.com' },
  judge: { uid: 'judge1', email: 'judge@example.com' },
  judge2: { uid: 'judge2', email: 'judge2@example.com' },
  driver: { uid: 'driver1', email: 'driver@example.com' },
  driver2: { uid: 'driver2', email: 'driver2@example.com' },
  sponsor: { uid: 'sponsor1', email: 'sponsor@example.com' },
  // Moderators (contest-day helpers) with different jobs switched on.
  desk: { uid: 'desk1', email: 'desk@example.com' },        // check-in desk: present, tech, pay, walkin
  marshal: { uid: 'marsh1', email: 'marshal@example.com' }, // judges, order, calls
  head: { uid: 'head1', email: 'head@example.com' },        // editscore, disputes, undopay, free, vote, prizes, announce
  expired: { uid: 'exp1', email: 'expired@example.com' },   // every job, but access ended
  scoped: { uid: 'scope1', email: 'scoped@example.com' },   // every job, only the 'closed' event
  helper: { uid: 'help1', email: 'helper@example.com' },    // setup, ties (season and series jobs)
  stranger: { uid: 'stranger1', email: 'stranger@example.com' },
};
const as = (u, verified = true) => env.authenticatedContext(u.uid, { email: u.email, email_verified: verified }).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const d = (db, path) => doc(db, path);

// A registration that passes validEntry() for the given user.
function entry(u, extra = {}) {
  return { name: 'Pat Driver', email: u.email, counts: { c18: 1 }, young: 0, adult: true, ack: true, judge: 'no',
    present: false, free: 0, ts: NOW, ...extra };
}
const parentEntry = (u, extra = {}) => entry(u, { young: 2, kidNames: ['Sam', 'Jo'], kidCounts: { k0: { c18: 1 }, k1: { c24: 1 } }, ...extra });

async function seed() {
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    const put = (p, v) => setDoc(doc(db, p), v);
    await put('admins/admin1', { name: 'Admin' });
    await put('competitions/comp1', { name: 'Mini Rock Rumble', status: 'active' });
    await put('competitions/comp2', { name: 'Other Series', status: 'active' });
    const member = (email, compId, role, perms = [], extra = {}) => put(`members/${email}__${compId}`, { email, compId, role, perms, events: [], until: 0, name: '', addedBy: 'admin@example.com', at: NOW, ...extra });
    await member('mod@example.com', 'comp1', 'organizer');
    await member('othermod@example.com', 'comp2', 'organizer');
    await member('desk@example.com', 'comp1', 'moderator', ['present', 'tech', 'pay', 'walkin']);
    await member('marshal@example.com', 'comp1', 'moderator', ['judges', 'order', 'calls']);
    await member('head@example.com', 'comp1', 'moderator', ['editscore', 'disputes', 'undopay', 'free', 'vote', 'prizes', 'announce']);
    await member('expired@example.com', 'comp1', 'moderator', ALL_PERMS, { until: NOW - 60e3 });
    await member('scoped@example.com', 'comp1', 'moderator', ALL_PERMS, { events: ['closed'] });
    await member('helper@example.com', 'comp1', 'moderator', ['setup', 'ties']);
    await put('contests/open', { compId: 'comp1', name: 'Open event', regMode: 'open', published: true });
    await put('contests/closed', { compId: 'comp1', name: 'Closed event', regMode: 'closed' });
    await put('contests/legacy', { compId: 'comp1', regOpen: true });
    await put('contests/past', { compId: 'comp1', regMode: 'open', regUntil: NOW - 60e3 });
    await put('contests/auto', { compId: 'comp1', regMode: 'auto', published: false, regFrom: NOW - 60e3 });
    await put('contests/other', { compId: 'comp2', regMode: 'open', published: true });
    await put('contests/later', { compId: 'comp1', name: 'Later event', regMode: 'auto', published: true, regFrom: NOW + 864e5 });
    await put('contests/earlyev', { compId: 'comp1', name: 'Early event', regMode: 'auto', published: true, regFrom: NOW + 864e5, regEarlyFrom: NOW - 60e3 });
    await put('returning/comp1~driver@example.com', { compId: 'comp1', email: 'driver@example.com', name: 'Pat', source: 'checkin', at: NOW });
    for (const cid of ['open', 'closed']) {
      await put(`contests/${cid}/private/judging`, { pin: PIN });
      await put(`contests/${cid}/judges/judge1`, { pin: PIN, name: 'Jamie Judge' });
      await put(`contests/${cid}/judges/judge2`, { pin: PIN, name: 'Jo Judge' });
      await put(`contests/${cid}/entries/driver1`, parentEntry(users.driver));
      // r1 is being run (live score), r2 is finished (final score), r3 is still waiting in line.
      const run = { uid: 'driver1', classId: 'c18', k: 0, display: 'Pat D.', present: true, tech: true, paid: true };
      await put(`contests/${cid}/runs/r1`, { ...run, state: 'running', startedAt: NOW });
      await put(`contests/${cid}/runs/r2`, { ...run, state: 'done', finishedAt: NOW });
      await put(`contests/${cid}/runs/r3`, { ...run, present: false, tech: false, paid: false, state: 'waiting' });
      await put(`contests/${cid}/scores/r1`, { runId: 'r1', status: 'live', total: 3 });
      await put(`contests/${cid}/scores/r2`, { runId: 'r2', status: 'final', total: 3 });
      for (const r of ['r1', 'r2']) for (const j of ['judge1', 'judge2']) await put(`contests/${cid}/cards/${r}_${j}`, { uid: j, runId: r, counts: {} });
      await put(`contests/${cid}/sigs/r1`, { img: 'data:image/png;base64,AAAA', by: 'Parent' });
      await put(`contests/${cid}/prizes/p1`, { title: 'Gift card', sponsorId: 'sp1', winner: { uid: 'driver1' },
        make: { needed: true, by: '2026-12-01', status: 'todo', how: '', received: null } });
      await put(`contests/${cid}/prizes/p2`, { title: 'Other prize', sponsorId: 'sp2' });
      await put(`contests/${cid}/prizeCodes/p1`, { code: 'ABC-123', terms: '' });
      await put(`contests/${cid}/prizeCodes/p2`, { code: 'XYZ-999', terms: '' });
      await put(`contests/${cid}/prizeCosts/p1`, { cost: 25 });
      await put(`contests/${cid}/shipping/driver1`, { name: 'Pat', line1: '1 Main St', city: 'Town', state: 'TX', zip: '75001' });
      await put(`contests/${cid}/push/driver1`, { subs: {}, email: users.driver.email });
      await put(`contests/${cid}/perks/x`, { code: 'SAVE10' });
      await put(`contests/${cid}/audit/a1`, { runId: 'r1', by: 'admin1', action: 'edit' });
    }
    await put('sponsorAccess/sponsor@example.com__comp1', { email: 'sponsor@example.com', compId: 'comp1', sid: 'sp1' });
    await put('payinfo/mod1', { venmo: { handle: '@mod', qr: '' } });
    await put('profiles/driver1', { first: 'Pat', last: 'Driver', carNumber: '12' });
    await put('profiles/driver1/private/address', { line1: '1 Main St' });
    await put('profiles/driver1/cars/t1', { name: 'Blue truck', number: '12', scale: '1/24', ts: NOW });
    await put('bugs/b1', { msg: 'Something broke', status: 'new' });
  });
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-switchback',
    firestore: { host, port: Number(port), rules: readFileSync(join(here, '../../firestore.rules'), 'utf8') },
  });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); await seed(); });

// ---------------------------------------------------------------- roles
test('admins: only you can read your own admin doc; nobody can write one', async () => {
  await assertSucceeds(getDoc(d(as(users.admin), 'admins/admin1')));
  await assertFails(getDoc(d(as(users.mod), 'admins/admin1')));
  await assertFails(setDoc(d(as(users.stranger), 'admins/stranger1'), { name: 'me' }));
  await assertFails(setDoc(d(as(users.admin), 'admins/mod1'), { name: 'promote' }));
});

// ---------------------------------------------------------------- organizers (user 'mod')
test('organizers: edit their own competition but not its status, and not another competition', async () => {
  const mod = as(users.mod);
  await assertSucceeds(updateDoc(d(mod, 'competitions/comp1'), { name: 'MRR 2027' }));
  await assertFails(updateDoc(d(mod, 'competitions/comp1'), { status: 'approved-by-me' }));
  await assertFails(updateDoc(d(mod, 'competitions/comp1'), { modEmails: [] }));
  await assertFails(updateDoc(d(mod, 'competitions/comp2'), { name: 'hijack' }));
  await assertFails(setDoc(d(mod, 'competitions/comp3'), { name: 'new', modEmails: ['mod@example.com'] }));
  await assertFails(deleteDoc(d(mod, 'competitions/comp1')));
});

test('series and ties: organizers keep series on the season; moderators with the jobs pick an event\'s season/series and settle ties', async () => {
  const mod = as(users.mod), help = as(users.helper), desk = as(users.desk), scoped = as(users.scoped);
  const ok = { compId: 'comp1', name: 'Winter', start: '2026-12-01', end: '2027-03-31', published: true, series: [{ id: 'cup', name: 'Cup', points: [], bestN: 0, minRule: 'all', awards: true, final: false }], ties: {} };
  await assertSucceeds(setDoc(d(mod, 'seasons/s1'), ok));
  await assertFails(updateDoc(d(mod, 'seasons/s1'), { series: 'cup' }), 'series must be a list');
  await assertFails(updateDoc(d(mod, 'seasons/s1'), { ties: 'x' }), 'ties must be a map');
  const tie = { 'season~a': { how: 'co', winner: '', drivers: ['p#self', 'q#self'], by: 'helper@example.com', at: NOW } };
  await assertSucceeds(updateDoc(d(help, 'seasons/s1'), { ties: tie }));
  await assertFails(updateDoc(d(help, 'seasons/s1'), { ties: {}, name: 'x' }), 'ties only');
  await assertFails(updateDoc(d(desk, 'seasons/s1'), { ties: {} }), 'needs the ties job');
  await assertFails(updateDoc(d(scoped, 'seasons/s1'), { ties: {} }), 'event-limited moderators can\'t settle season ties');
  await assertSucceeds(updateDoc(d(help, 'contests/open'), { seasonId: 's1', seriesId: 'cup', countsSeason: false }));
  await assertFails(updateDoc(d(help, 'contests/open'), { name: 'renamed' }), 'nothing else in setup');
  // Classes on/off: one competition class added exactly as the competition has it, or one taken off. No fee edits.
  await updateDoc(d(mod, 'competitions/comp1'), { classes: [{ id: 'cc-a', name: 'A', scale: '1/24', feeAdult: 10, feeYoung: 5, rules: '' }, { id: 'cc-b', name: 'B', scale: '', feeAdult: 10, feeYoung: 5, rules: '' }] });
  const ka = { id: 'k1', compClassId: 'cc-a', name: 'A', scale: '1/24', courseId: '', feeAdult: 10, feeYoung: 5, rules: '' };
  const kb = { id: 'k2', compClassId: 'cc-b', name: 'B', scale: '', courseId: '', feeAdult: 10, feeYoung: 5, rules: '' };
  await assertSucceeds(updateDoc(d(help, 'contests/open'), { classes: [ka] }), 'switch a class on');
  await assertFails(updateDoc(d(help, 'contests/open'), { classes: [{ ...ka, feeAdult: 0 }] }), 'can\'t change a fee');
  await assertFails(updateDoc(d(help, 'contests/open'), { classes: [ka, { ...kb, feeYoung: 0 }] }), 'added class must match the competition');
  await assertFails(updateDoc(d(help, 'contests/open'), { classes: [ka, { ...kb, compClassId: 'cc-x', name: 'X' }] }), 'only competition classes');
  await assertFails(updateDoc(d(help, 'contests/open'), { classes: [ka, kb, { ...kb, id: 'k3' }] }), 'one at a time');
  await assertSucceeds(updateDoc(d(help, 'contests/open'), { classes: [ka, kb] }), 'switch another on');
  await assertSucceeds(updateDoc(d(help, 'contests/open'), { classes: [kb] }), 'switch one off');
  await assertSucceeds(updateDoc(d(mod, 'contests/open'), { classes: [{ ...kb, feeAdult: 15 }] }), 'organizers still set event fees');
  await assertSucceeds(updateDoc(d(mod, 'seasons/s1'), { classesOff: ['cc-a'] }));
  await assertFails(updateDoc(d(mod, 'seasons/s1'), { classesOff: 'cc-a' }), 'classesOff must be a list');
  await assertSucceeds(updateDoc(d(mod, 'competitions/comp1'), { classes: [{ id: 'cc-a', name: 'A' }], classesMigrated: true }), 'organizers keep the class list');
  await assertFails(updateDoc(d(help, 'competitions/comp1'), { classes: [] }), 'moderators can\'t');
  await assertFails(updateDoc(d(desk, 'contests/open'), { seriesId: 'cup' }), 'needs the setup job');
  await assertFails(updateDoc(d(help, 'contests/other'), { seriesId: 'cup' }), 'other competition');
});

test('seasons: anyone reads them; only the competition\'s organizers (or admin) manage them', async () => {
  const mod = as(users.mod), other = as(users.otherMod), admin = as(users.admin), ok = { compId: 'comp1', name: 'Winter 2026\u201327', start: '2026-12-01', end: '2027-03-31', published: true, points: [25, 20] };
  await assertSucceeds(setDoc(d(mod, 'seasons/w1'), ok));
  await assertSucceeds(getDoc(d(anon(), 'seasons/w1')));
  await assertSucceeds(updateDoc(d(mod, 'seasons/w1'), { final: true }));
  const honors = { clean: { winners: [{ driver: 'u1#self', name: 'Al B.' }], at: 1 } };
  await assertSucceeds(updateDoc(d(mod, 'seasons/w1'), { honors }));
  await assertFails(updateDoc(d(mod, 'seasons/w1'), { honors: 'x' }), 'honors must be a map');
  await assertFails(updateDoc(d(other, 'seasons/w1'), { honors }), 'not their competition');
  await assertFails(updateDoc(d(as(users.driver), 'seasons/w1'), { honors }), 'drivers can\'t give themselves an award');
  await assertFails(updateDoc(d(mod, 'seasons/w1'), { compId: 'comp2' }), 'can\'t move a season to another competition');
  await assertFails(updateDoc(d(mod, 'seasons/w1'), { end: '2026-11-01' }), 'must end after it starts');
  await assertFails(setDoc(d(mod, 'seasons/x1'), { ...ok, compId: 'comp2' }), 'not their competition');
  await assertFails(updateDoc(d(other, 'seasons/w1'), { name: 'hijack' }));
  await assertFails(setDoc(d(as(users.driver), 'seasons/x2'), ok));
  await assertFails(deleteDoc(d(as(users.desk), 'seasons/w1')), 'moderators can\'t');
  await assertSucceeds(setDoc(d(admin, 'seasons/x3'), { ...ok, compId: 'comp2' }));
  await assertSucceeds(deleteDoc(d(mod, 'seasons/w1')));
});

test('organizers: need a verified email to count as a moderator', async () => {
  await assertFails(updateDoc(d(as(users.mod, false), 'competitions/comp1'), { name: 'x' }));
  await assertFails(getDoc(d(as(users.mod, false), 'contests/open/entries/driver1')));
});

test('organizers: create, edit and delete events only in their own competition', async () => {
  const mod = as(users.mod);
  await assertSucceeds(setDoc(d(mod, 'contests/new1'), { compId: 'comp1', name: 'New' }));
  await assertFails(setDoc(d(mod, 'contests/new2'), { compId: 'comp2', name: 'New' }));
  await assertFails(updateDoc(d(mod, 'contests/open'), { compId: 'comp2' }));
  await assertFails(updateDoc(d(mod, 'contests/other'), { name: 'x' }));
  await assertSucceeds(updateDoc(d(as(users.admin), 'contests/open'), { compId: 'comp2' }));
  await assertSucceeds(deleteDoc(d(mod, 'contests/closed')));
  await assertFails(deleteDoc(d(mod, 'contests/other')));
});

test('organizers: are staff only for their own competition\'s events', async () => {
  const other = as(users.otherMod);
  await assertFails(getDoc(d(other, 'contests/open/entries/driver1')));
  await assertFails(getDoc(d(other, 'contests/open/private/judging')));
  await assertFails(setDoc(d(other, 'contests/open/runs/r9'), { uid: 'x' }));
  await assertSucceeds(getDoc(d(as(users.mod), 'contests/open/private/judging')));
});

test('course links: organizers any time, everyone else only once they open', async () => {
  const p = 'contests/open/courseLinks/all', links = { c1: 'https://builder.crawlagon3d.com/c/x' }, org = as(users.mod);
  const others = [anon(), as(users.driver), as(users.judge), as(users.desk), as(users.otherMod)];
  for (const from of [NOW + 3600e3, 0]) {
    await assertSucceeds(setDoc(d(org, p), { links, from }));
    for (const db of others) { await assertFails(getDoc(d(db, p))); await assertFails(getDocs(collection(db, 'contests/open/courseLinks'))); }
    await assertSucceeds(getDoc(d(org, p))); await assertSucceeds(getDoc(d(as(users.admin), p)));
  }
  await assertSucceeds(setDoc(d(org, p), { from: NOW - 60e3 }, { merge: true }));
  for (const db of others) { await assertSucceeds(getDoc(d(db, p))); await assertFails(setDoc(d(db, p), { from: 1 }, { merge: true })); }
  await assertSucceeds(getDoc(d(org, 'contests/closed/courseLinks/all')));   // none saved yet
  await assertFails(getDoc(d(as(users.driver), 'contests/closed/courseLinks/all')));
});

test('organizers: manage sponsors, inventory and sponsor access for their own competition only', async () => {
  const mod = as(users.mod);
  await assertSucceeds(setDoc(d(mod, 'competitions/comp1/sponsors/sp1'), { name: 'Acme' }));
  await assertFails(setDoc(d(mod, 'competitions/comp2/sponsors/sp1'), { name: 'Acme' }));
  await assertSucceeds(setDoc(d(mod, 'competitions/comp1/inventory/i1'), { n: 3 }));
  await assertFails(getDoc(d(as(users.driver), 'competitions/comp1/inventory/i1')));
  await assertSucceeds(setDoc(d(mod, 'sponsorAccess/new@example.com__comp1'), { email: 'new@example.com', compId: 'comp1', sid: 'sp1' }));
  await assertFails(setDoc(d(mod, 'sponsorAccess/new@example.com__comp2'), { email: 'new@example.com', compId: 'comp2', sid: 'sp1' }));
  await assertFails(setDoc(d(mod, 'sponsorAccess/wrong-id'), { email: 'new@example.com', compId: 'comp1', sid: 'sp1' }));
});

// ---------------------------------------------------------------- registrations, youth/COPPA data
test('entries: a driver registers themselves while registration is open', async () => {
  const db = as(users.driver2);
  await assertSucceeds(setDoc(d(db, 'contests/open/entries/driver2'), entry(users.driver2)));
  await assertSucceeds(setDoc(d(db, 'contests/legacy/entries/driver2'), entry(users.driver2)));
});

test('entries: registration is refused when closed, past regUntil, or auto mode before publishing', async () => {
  const db = as(users.driver2);
  for (const cid of ['closed', 'past', 'auto']) await assertFails(setDoc(d(db, `contests/${cid}/entries/driver2`), entry(users.driver2)));
});

test('entries: you can only register as yourself, with a verified email that matches', async () => {
  await assertFails(setDoc(d(as(users.driver2), 'contests/open/entries/driver1'), entry(users.driver2)));
  await assertFails(setDoc(d(as(users.driver2), 'contests/open/entries/driver2'), entry(users.driver2, { email: 'someone@else.com' })));
  await assertFails(setDoc(d(as(users.driver2, false), 'contests/open/entries/driver2'), entry(users.driver2)));
  await assertFails(setDoc(d(anon(), 'contests/open/entries/driver2'), entry(users.driver2)));
});

test('entries: a driver cannot check themselves in or give themselves free entries', async () => {
  const db = as(users.driver2);
  await assertFails(setDoc(d(db, 'contests/open/entries/driver2'), entry(users.driver2, { present: true })));
  await assertFails(setDoc(d(db, 'contests/open/entries/driver2'), entry(users.driver2, { free: 1 })));
  await assertFails(updateDoc(d(as(users.driver), 'contests/open/entries/driver1'), { present: true }));
  await assertFails(updateDoc(d(as(users.driver), 'contests/open/entries/driver1'), { free: 2 }));
});

test('entries: youth limits (at most 6 youth, at most 6 kid names, form answers capped)', async () => {
  const db = as(users.driver2);
  const p = 'contests/open/entries/driver2';
  await assertSucceeds(setDoc(d(db, p), parentEntry(users.driver2)));
  await assertFails(setDoc(d(db, p), entry(users.driver2, { young: 7 })));
  await assertFails(setDoc(d(db, p), entry(users.driver2, { young: -1 })));
  await assertFails(setDoc(d(db, p), entry(users.driver2, { young: 1.5 })));
  await assertFails(setDoc(d(db, p), entry(users.driver2, { young: 1, kidNames: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] })));
  await assertFails(setDoc(d(db, p), entry(users.driver2, { kidNames: 'Sam' })));
  const answers = Object.fromEntries(Array.from({ length: 41 }, (_, i) => ['q' + i, 'x']));
  await assertFails(setDoc(d(db, p), entry(users.driver2, { answers })));
  await assertFails(setDoc(d(db, p), entry(users.driver2, { ack: false })));
  await assertFails(setDoc(d(db, p), entry(users.driver2, { judge: 'maybe' })));
});

test('entries (youth/COPPA): only the parent and staff can read a registration with kids on it', async () => {
  const p = 'contests/open/entries/driver1';
  await assertSucceeds(getDoc(d(as(users.driver), p)));
  await assertSucceeds(getDoc(d(as(users.mod), p)));
  await assertSucceeds(getDoc(d(as(users.admin), p)));
  await assertFails(getDoc(d(as(users.driver2), p)));
  await assertFails(getDoc(d(as(users.judge), p)));
  await assertFails(getDoc(d(as(users.sponsor), p)));
  await assertFails(getDoc(d(anon(), p)));
  await assertFails(getDocs(collection(as(users.driver2), 'contests/open/entries')));
  await assertSucceeds(getDocs(collection(as(users.mod), 'contests/open/entries')));
});

test('entries: after registration closes a driver may edit details but not classes, youth count or kids\' classes', async () => {
  const db = as(users.driver);
  const p = 'contests/closed/entries/driver1';
  await assertSucceeds(updateDoc(d(db, p), { name: 'Pat D.' }));
  await assertFails(updateDoc(d(db, p), { counts: { c18: 2 } }));
  await assertFails(updateDoc(d(db, p), { young: 3 }));
  await assertFails(updateDoc(d(db, p), { adult: false }));
  await assertFails(updateDoc(d(db, p), { kidCounts: { k0: { c30: 1 } } }));
  // Withdraw is still allowed before check-in.
  await assertSucceeds(updateDoc(d(db, p), { counts: {}, withdrawn: true, ts: NOW }));
});

test('entries: a driver cannot withdraw once checked in; only staff delete entries', async () => {
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), 'contests/closed/entries/driver1'), { present: true }));
  await assertFails(updateDoc(d(as(users.driver), 'contests/closed/entries/driver1'), { counts: {}, withdrawn: true, ts: NOW }));
  await assertFails(deleteDoc(d(as(users.driver), 'contests/open/entries/driver1')));
  await assertSucceeds(deleteDoc(d(as(users.mod), 'contests/open/entries/driver1')));
});

test('entries: staff can check people in and record payments', async () => {
  const mod = as(users.mod);
  await assertSucceeds(updateDoc(d(mod, 'contests/open/entries/driver1'), { present: true, free: 1,
    payments: [{ method: 'cash', amount: 10, at: NOW, by: 'mod1' }] }));
});

test('entries: the first-time answers, from the driver and the check-in desk', async () => {
  const p = 'contests/open/entries/driver1';
  await assertSucceeds(updateDoc(d(as(users.desk), p), { firstTime: true }));
  await assertSucceeds(updateDoc(d(as(users.desk), p), { kidFirst: [true, null] }));
  await assertFails(updateDoc(d(as(users.driver2), p), { firstTime: true }));
  await assertSucceeds(setDoc(d(as(users.driver2), 'contests/open/entries/driver2'), entry(users.driver2, { young: 1, kidFirst: [true] })));
  await assertFails(setDoc(d(as(users.driver2), 'contests/open/entries/driver2'), entry(users.driver2, { kidFirst: [1, 2, 3, 4, 5, 6, 7] })));
  await assertFails(setDoc(d(as(users.driver2), 'contests/open/entries/driver2'), entry(users.driver2, { firstTime: 'my age is 9' })));
});

test('entries: a driver cannot add or change payments, donations or the discount-email mark', async () => {
  const db = as(users.driver), p = 'contests/open/entries/driver1';
  await assertFails(updateDoc(d(db, p), { payments: [{ method: 'cash', amount: 50, at: NOW, by: 'driver1' }] }));
  await assertFails(updateDoc(d(db, p), { donations: [{ amount: 5 }] }));
  await assertFails(updateDoc(d(db, p), { perkMailed: NOW }));
  await assertFails(setDoc(d(as(users.driver2), 'contests/open/entries/driver2'), entry(users.driver2, { payments: [{ method: 'cash', amount: 10 }] })));
});

test('entries: after paying, a driver can still edit their registration (the app re-sends the payment records unchanged)', async () => {
  const payments = [{ method: 'venmo', amount: 10, at: NOW, by: 'mod@example.com' }], donations = [{ amount: 5, method: 'cash', at: NOW, by: 'mod@example.com' }];
  await assertSucceeds(updateDoc(d(as(users.mod), 'contests/open/entries/driver1'), { payments, donations, perkMailed: NOW }));
  // The registration form saves the whole entry (no merge), carrying the organizer's fields along.
  await assertSucceeds(setDoc(d(as(users.driver), 'contests/open/entries/driver1'), parentEntry(users.driver, { name: 'Pat Driver Jr', payments, donations, perkMailed: NOW })));
  // An older app that drops them is refused rather than silently erasing the payment.
  await assertFails(setDoc(d(as(users.driver), 'contests/open/entries/driver1'), parentEntry(users.driver)));
  // Withdrawing (the app copies the whole entry) still works.
  let snap; await env.withSecurityRulesDisabled(async ctx => { snap = (await getDoc(doc(ctx.firestore(), 'contests/open/entries/driver1'))).data(); });
  await assertSucceeds(setDoc(d(as(users.driver), 'contests/open/entries/driver1'), { ...snap, counts: {}, wait: {}, withdrawn: true, ts: NOW }));
});

test('entries (youth/COPPA): kid names are short first names or nicknames only', async () => {
  const db = as(users.driver2), p = 'contests/open/entries/driver2';
  await assertFails(setDoc(d(db, p), entry(users.driver2, { young: 1, kidNames: ['Samuel Alexander Smith, born 2018-04-02, Lincoln Elementary'] })));
  await assertFails(setDoc(d(db, p), entry(users.driver2, { young: 6, kidNames: ['A', 'B', 'C', 'D', 'E', 'x'.repeat(21)] })));
  await assertFails(setDoc(d(db, p), entry(users.driver2, { young: 1, kidNames: [{ first: 'Sam', dob: '2018' }] })));
  await assertSucceeds(setDoc(d(db, p), entry(users.driver2, { young: 6, kidNames: ['Sam', 'Jo', '', 'Turbo', 'Lil Rock', 'x'.repeat(20)] })));
  await assertSucceeds(setDoc(d(db, p), entry(users.driver2, { young: 0, kidNames: [] })));
});

// ---------------------------------------------------------------- payments
test('payinfo: an organizer writes only their own payment codes, with only known methods', async () => {
  await assertSucceeds(setDoc(d(as(users.mod), 'payinfo/mod1'), { venmo: { handle: '@mod2' }, zelle: { handle: 'x' } }));
  await assertFails(setDoc(d(as(users.mod), 'payinfo/mod1'), { bitcoin: 'x' }));
  await assertFails(setDoc(d(as(users.stranger), 'payinfo/mod1'), { venmo: { handle: '@thief' } }));
  await assertSucceeds(getDoc(d(as(users.driver), 'payinfo/mod1')));
  await assertFails(getDoc(d(anon(), 'payinfo/mod1')));
});

test('runs: paid and tech ticks are set by staff; drivers and the public cannot', async () => {
  await assertSucceeds(updateDoc(d(as(users.mod), 'contests/open/runs/r1'), { paid: true, tech: true, present: true }));
  await assertFails(updateDoc(d(as(users.driver), 'contests/open/runs/r1'), { paid: true }));
  await assertFails(updateDoc(d(anon(), 'contests/open/runs/r1'), { paid: true }));
  await assertFails(setDoc(d(as(users.judge), 'contests/open/runs/r9'), { uid: 'driver1' }));
  await assertFails(deleteDoc(d(as(users.judge), 'contests/open/runs/r1')));
  await assertSucceeds(getDoc(d(anon(), 'contests/open/runs/r1')));
});

test('runs: judges move runs along but cannot change check-in ticks or who the run is', async () => {
  const j = as(users.judge), p = 'contests/open/runs/r3';
  for (const bad of [{ paid: true }, { tech: true }, { present: true }, { uid: 'driver2' }, { classId: 'c24' }, { display: 'Someone else' }, { kid: 0 }, { young: true }])
    await assertFails(updateDoc(d(j, p), bad));
  // What the judge screens write: call, start (countdown), stop, finish, send to the back, cancel a countdown.
  await assertSucceeds(updateDoc(d(j, p), { state: 'called', calledAt: NOW }));
  await assertSucceeds(updateDoc(d(j, p), { state: 'running', startedAt: NOW + 3000, stoppedMs: null, startedBy: 'judge1' }));
  await assertSucceeds(updateDoc(d(j, p), { stoppedMs: 61234 }));
  await assertSucceeds(updateDoc(d(j, p), { state: 'done', finishedAt: NOW }));
  await assertSucceeds(updateDoc(d(j, p), { state: 'waiting', seq: NOW, skips: 1 }));
  await assertSucceeds(updateDoc(d(j, p), { state: 'called', startedAt: null }));
  // Writing the same values back (an undo restoring a snapshot) is fine.
  await assertSucceeds(setDoc(d(j, p), { paid: false, tech: false, state: 'waiting' }, { merge: true }));
});

// ---------------------------------------------------------------- judges
test('judges: joining needs the event PIN', async () => {
  const db = as(users.stranger), p = 'contests/open/judges/stranger1', tp = 'contests/open/pinTries/stranger1';
  // The app saves the try first, then creates the judge doc.
  await assertSucceeds(setDoc(d(db, tp), { n: 1, guess: '0000', at: serverTimestamp() }));
  await assertFails(setDoc(d(db, p), { pin: '0000', name: 'Guess' }));
  await assertFails(setDoc(d(db, p), { pin: PIN, name: 'Guess' }));   // right PIN, but it wasn't the saved try
  await assertSucceeds(updateDoc(d(db, tp), { n: 2, guess: PIN, at: serverTimestamp() }));
  await assertSucceeds(setDoc(d(db, p), { pin: PIN, name: 'Helper', email: users.stranger.email, ts: NOW }));
  await assertFails(setDoc(d(db, 'contests/open/judges/driver2'), { pin: PIN }));
  await assertFails(setDoc(d(anon(), 'contests/open/judges/x'), { pin: PIN }));
});

test("judges: the PIN can't be guessed endlessly (5 tries, then a 15-minute wait)", async () => {
  const db = as(users.stranger), tp = 'contests/open/pinTries/stranger1', p = 'contests/open/judges/stranger1';
  for (let n = 1; n <= 5; n++) await assertSucceeds(setDoc(d(db, tp), { n, guess: String(1000 + n), at: serverTimestamp() }));
  await assertFails(setDoc(d(db, tp), { n: 6, guess: PIN, at: serverTimestamp() }));
  await assertFails(setDoc(d(db, tp), { n: 1, guess: PIN, at: serverTimestamp() }));   // can't start over early
  await assertFails(setDoc(d(db, p), { pin: PIN }));
  await assertFails(deleteDoc(d(db, tp)));
  // Tries must count up by one, stamped with the server's time, from the person themselves.
  await assertFails(setDoc(d(as(users.driver2), 'contests/open/pinTries/driver2'), { n: 3, guess: '1', at: serverTimestamp() }));
  await assertFails(setDoc(d(as(users.driver2), 'contests/open/pinTries/driver2'), { n: 1, guess: '1', at: Timestamp.fromMillis(NOW) }));
  await assertFails(setDoc(d(as(users.driver2), 'contests/open/pinTries/stranger1'), { n: 1, guess: '1', at: serverTimestamp() }));
  await assertFails(getDoc(d(as(users.driver2), tp)));
  // Both writes in one batch don't get around it: the judge doc checks the try saved before.
  const db2 = as(users.driver2), b = writeBatch(db2);
  b.set(d(db2, 'contests/open/pinTries/driver2'), { n: 1, guess: PIN, at: serverTimestamp() });
  b.set(d(db2, 'contests/open/judges/driver2'), { pin: PIN });
  await assertFails(b.commit());
  // After 15 minutes the count starts over; an organizer can also clear it.
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), tp), { at: Timestamp.fromMillis(Date.now() - 16 * 60e3) }));
  await assertSucceeds(setDoc(d(db, tp), { n: 1, guess: PIN, at: serverTimestamp() }));
  await assertSucceeds(setDoc(d(db, p), { pin: PIN, name: 'Helper' }));
  await assertSucceeds(deleteDoc(d(as(users.mod), tp)));
});

test('judges: the PIN itself is staff-only', async () => {
  await assertFails(getDoc(d(as(users.judge), 'contests/open/private/judging')));
  await assertFails(getDoc(d(as(users.driver), 'contests/open/private/judging')));
  await assertFails(getDoc(d(anon(), 'contests/open/private/judging')));
  await assertFails(setDoc(d(as(users.judge), 'contests/open/private/judging'), { pin: '1111' }));
});

test('judges: a judge can only toggle their own off-duty flag', async () => {
  const db = as(users.judge);
  await assertSucceeds(updateDoc(d(db, 'contests/open/judges/judge1'), { off: true }));
  await assertFails(updateDoc(d(db, 'contests/open/judges/judge1'), { name: 'Head Judge' }));
  await assertFails(updateDoc(d(db, 'contests/open/judges/judge1'), { off: 'yes' }));
  await assertFails(updateDoc(d(db, 'contests/open/judges/judge2'), { off: true }));
  await assertFails(getDoc(d(db, 'contests/open/judges/judge2')));
  await assertFails(deleteDoc(d(db, 'contests/open/judges/judge2')));
  await assertSucceeds(deleteDoc(d(as(users.mod), 'contests/open/judges/judge2')));
});

test('judges: an organizer removes a judge; they lose judge rights until they enter the PIN again', async () => {
  const org = as(users.mod), j = as(users.judge);
  await assertSucceeds(setDoc(d(j, 'contests/open/seats/A'), { lead: { uid: 'judge1' } }));
  // What the app's Remove button does: delete the judge doc and PIN tries, then clear the seat.
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'contests/open/pinTries/judge1'), { n: 1, guess: PIN, at: Timestamp.fromMillis(NOW) }));
  await assertSucceeds(deleteDoc(d(org, 'contests/open/judges/judge1')));
  await assertSucceeds(deleteDoc(d(org, 'contests/open/pinTries/judge1')));
  await assertSucceeds(setDoc(d(org, 'contests/open/seats/A'), { lead: null }, { merge: true }));
  // Removed: no seat, no scores, no cards.
  await assertFails(setDoc(d(j, 'contests/open/seats/A'), { lead: { uid: 'judge1' } }));
  await assertFails(setDoc(d(j, 'contests/open/scores/r9'), { runId: 'r9', status: 'live' }));
  // Back in only with the PIN.
  await assertFails(setDoc(d(j, 'contests/open/judges/judge1'), { pin: PIN, name: 'Jamie Judge' }));
  await assertSucceeds(setDoc(d(j, 'contests/open/pinTries/judge1'), { n: 1, guess: PIN, at: serverTimestamp() }));
  await assertSucceeds(setDoc(d(j, 'contests/open/judges/judge1'), { pin: PIN, name: 'Jamie Judge' }));
  await assertSucceeds(setDoc(d(j, 'contests/open/seats/A'), { lead: { uid: 'judge1' } }));
  // A driver or a desk moderator can't remove a judge.
  await assertFails(deleteDoc(d(as(users.driver), 'contests/open/judges/judge2')));
  await assertFails(deleteDoc(d(as(users.desk), 'contests/open/judges/judge2')));
});

test('judges: a judge of one event has no judge rights at another', async () => {
  await env.withSecurityRulesDisabled(ctx => deleteDoc(doc(ctx.firestore(), 'contests/closed/judges/judge1')));
  await assertFails(setDoc(d(as(users.judge), 'contests/closed/scores/r3'), { runId: 'r3', status: 'live' }));
  await assertFails(getDoc(d(as(users.judge), 'contests/closed/sigs/r1')));
});

test('scores: judges create and change live scores; only staff change final ones', async () => {
  const j = as(users.judge);
  await assertSucceeds(updateDoc(d(j, 'contests/open/scores/r1'), { total: 5 }));
  await assertSucceeds(setDoc(d(j, 'contests/open/scores/r1'), { runId: 'r1', status: 'final', total: 5, judgeUid: 'judge1' }, { merge: true }));
  await assertFails(updateDoc(d(j, 'contests/open/scores/r2'), { total: -50 }));
  await assertFails(deleteDoc(d(j, 'contests/open/scores/r2')));
  await assertSucceeds(updateDoc(d(as(users.mod), 'contests/open/scores/r2'), { total: 4, edited: true, history: [] }));
  await assertFails(setDoc(d(as(users.driver), 'contests/open/scores/r3'), { runId: 'r3', status: 'live' }));
  await assertSucceeds(getDoc(d(anon(), 'contests/open/scores/r2')));
});

test('results: anyone reads them; organizers and moderators who may finalize or edit scores write them', async () => {
  const r = { classId: 'c18', name: '1/18', scale: '1/18', at: 1, limitMs: 1, buttons: [], judges: { judge1: 2 }, rows: [] }, path = 'contests/open/results/c18';
  for (const u of [users.driver, users.judge, users.desk, users.otherMod, users.expired]) await assertFails(setDoc(d(as(u), path), r));
  await assertFails(setDoc(d(anon(), path), r));
  await assertSucceeds(setDoc(d(as(users.mod), path), r));
  await assertSucceeds(setDoc(d(as(users.head), path), { ...r, at: 2 }));
  await assertFails(setDoc(d(as(users.mod), path), { ...r, classId: 'c24' }));
  await assertFails(setDoc(d(as(users.mod), path), { ...r, email: 'x@example.com' }));
  await assertSucceeds(getDoc(d(anon(), path)));
  await assertFails(deleteDoc(d(as(users.driver), path)));
  await assertSucceeds(deleteDoc(d(as(users.mod), path)));
});

test('scores: a judge only scores a run that has been called or started, under its own id, without organizer edit fields', async () => {
  const j = as(users.judge);
  await env.withSecurityRulesDisabled(ctx => deleteDoc(doc(ctx.firestore(), 'contests/open/scores/r1')));
  await assertFails(setDoc(d(j, 'contests/open/scores/r3'), { runId: 'r3', status: 'final', total: -99 }));   // still waiting in line
  await assertFails(setDoc(d(j, 'contests/open/scores/r9'), { runId: 'r9', status: 'final', total: -99 }));   // no such run
  await assertFails(setDoc(d(j, 'contests/open/scores/r1'), { runId: 'r3', status: 'live' }));
  await assertFails(setDoc(d(j, 'contests/open/scores/r1'), { runId: 'r1', status: 'approved' }));
  await assertFails(setDoc(d(j, 'contests/open/scores/r1'), { runId: 'r1', status: 'live', edited: true, history: [] }));
  await assertSucceeds(setDoc(d(j, 'contests/open/scores/r1'), { runId: 'r1', status: 'live', total: 0 }));
  // Single-judge submit straight to final (no live save got through) still works, as does the second judge finalizing.
  await env.withSecurityRulesDisabled(ctx => deleteDoc(doc(ctx.firestore(), 'contests/open/scores/r1')));
  await assertSucceeds(setDoc(d(as(users.judge2), 'contests/open/scores/r1'), { runId: 'r1', status: 'final', twoJudge: true, judgeUid: 'judge1', total: 2 }));
});

test('cards: a judge writes only their own scorecard', async () => {
  const j = as(users.judge);
  await assertSucceeds(setDoc(d(j, 'contests/open/cards/r1_judge1'), { uid: 'judge1', runId: 'r1', counts: { touch: 1 } }));
  await assertFails(setDoc(d(j, 'contests/open/cards/r1_judge2'), { uid: 'judge2', runId: 'r1', counts: {} }));
  await assertFails(setDoc(d(j, 'contests/open/cards/r1_judge2'), { uid: 'judge1', runId: 'r1', counts: {} }));
  await assertSucceeds(getDoc(d(as(users.judge2), 'contests/open/cards/r1_judge1')));
  await assertFails(getDoc(d(as(users.driver), 'contests/open/cards/r1_judge1')));
});

test("cards: once a run's score is final, judges can't delete its cards; voiding a live run still clears both", async () => {
  const j = as(users.judge2);
  await assertFails(deleteDoc(d(j, 'contests/open/cards/r2_judge1')));
  await assertFails(deleteDoc(d(j, 'contests/open/cards/r2_judge2')));
  await assertSucceeds(deleteDoc(d(as(users.mod), 'contests/open/cards/r2_judge1')));
  // Void (the app's order): delete the live score, then both cards, then send the run back to the line.
  await assertSucceeds(deleteDoc(d(j, 'contests/open/scores/r1')));
  await assertSucceeds(deleteDoc(d(j, 'contests/open/cards/r1_judge1')));
  await assertSucceeds(deleteDoc(d(j, 'contests/open/cards/r1_judge2')));
  await assertSucceeds(updateDoc(d(j, 'contests/open/runs/r1'), { state: 'called', startedAt: null }));
});

test('audit: judges and staff add history as themselves; nobody edits or deletes it', async () => {
  const entryA = { runId: 'r1', action: 'edit', by: 'judge1', at: NOW, before: {}, after: {}, reason: 'fix' };
  await assertSucceeds(setDoc(d(as(users.judge), 'contests/open/audit/a2'), entryA));
  await assertFails(setDoc(d(as(users.judge), 'contests/open/audit/a3'), { ...entryA, by: 'admin1' }));
  await assertFails(setDoc(d(as(users.judge), 'contests/open/audit/a4'), { ...entryA, sneaky: 1 }));
  await assertFails(updateDoc(d(as(users.admin), 'contests/open/audit/a1'), { action: 'none' }));
  await assertFails(deleteDoc(d(as(users.admin), 'contests/open/audit/a1')));
  await assertFails(getDoc(d(as(users.judge), 'contests/open/audit/a1')));
  await assertFails(setDoc(d(as(users.driver), 'contests/open/audit/a5'), { ...entryA, by: 'driver1' }));
});

test('signatures (includes parents signing for kids): judges and staff only', async () => {
  await assertSucceeds(getDoc(d(as(users.judge), 'contests/open/sigs/r1')));
  await assertSucceeds(getDoc(d(as(users.mod), 'contests/open/sigs/r1')));
  await assertFails(getDoc(d(as(users.driver), 'contests/open/sigs/r1')));
  await assertFails(getDoc(d(anon(), 'contests/open/sigs/r1')));
  await assertSucceeds(setDoc(d(as(users.judge), 'contests/open/sigs/r2'), { img: 'data:image/png;base64,AA' }));
  await assertFails(setDoc(d(as(users.judge), 'contests/open/sigs/r2'), { img: 'x'.repeat(300001) }));
  await assertFails(deleteDoc(d(as(users.judge), 'contests/open/sigs/r1')));
});

test('seats and breaks: judges and staff only', async () => {
  await assertSucceeds(setDoc(d(as(users.judge), 'contests/open/seats/A'), { lead: { uid: 'judge1' } }));
  await assertFails(setDoc(d(as(users.driver), 'contests/open/seats/A'), { lead: { uid: 'driver1' } }));
  await assertSucceeds(setDoc(d(as(users.judge), 'contests/open/breaks/b1'), { uid: 'judge1' }));
  await assertFails(deleteDoc(d(as(users.judge), 'contests/open/breaks/b1')));
  await assertFails(getDoc(d(as(users.driver), 'contests/open/breaks/b1')));
});

test('disputes, prize costs, private and common prizes: staff only', async () => {
  for (const p of ['contests/open/disputes/x', 'contests/open/prizeCosts/p1', 'contests/open/private/judging', 'contests/open/commonPrizes/g1']) {
    await assertFails(getDoc(d(as(users.judge), p)));
    await assertFails(getDoc(d(as(users.driver), p)));
    await assertSucceeds(getDoc(d(as(users.mod), p)));
  }
});

// ---------------------------------------------------------------- sponsors and prizes
test('prize codes: staff, that prize\'s sponsor and the winner can read; nobody else', async () => {
  await assertSucceeds(getDoc(d(as(users.sponsor), 'contests/open/prizeCodes/p1')));
  await assertFails(getDoc(d(as(users.sponsor), 'contests/open/prizeCodes/p2')));
  await assertSucceeds(getDoc(d(as(users.driver), 'contests/open/prizeCodes/p1')));
  await assertFails(getDoc(d(as(users.driver2), 'contests/open/prizeCodes/p1')));
  await assertFails(getDoc(d(as(users.judge), 'contests/open/prizeCodes/p1')));
  await assertSucceeds(getDoc(d(as(users.mod), 'contests/open/prizeCodes/p2')));
  await assertFails(getDoc(d(as(users.sponsor, false), 'contests/open/prizeCodes/p1')));
});

test('prizes: a sponsor can only move the make/deliver status of their own prize', async () => {
  const s = as(users.sponsor);
  const make = { needed: true, by: '2026-12-01', status: 'made', how: 'handoff', received: null };
  await assertSucceeds(updateDoc(d(s, 'contests/open/prizes/p1'), { make }));
  await assertFails(updateDoc(d(s, 'contests/open/prizes/p1'), { make: { ...make, by: '2027-01-01' } }));
  await assertFails(updateDoc(d(s, 'contests/open/prizes/p1'), { make: { ...make, received: NOW } }));
  await assertFails(updateDoc(d(s, 'contests/open/prizes/p1'), { make: { ...make, status: 'lost' } }));
  await assertFails(updateDoc(d(s, 'contests/open/prizes/p1'), { title: 'Better prize' }));
  await assertFails(updateDoc(d(s, 'contests/open/prizes/p2'), { make }));
  await assertFails(updateDoc(d(as(users.driver), 'contests/open/prizes/p1'), { winner: { uid: 'driver2' } }));
});

// ---- sponsors' product/prize photos (p1 is won, p2 belongs to another sponsor)
const JPG = 'data:image/jpeg;base64,' + 'A'.repeat(250000);
const pic = (extra = {}) => ({ state: 'waiting', photo: JPG, vary: false, ok: true, sid: 'sp1', by: 'sponsor1', at: NOW, ...extra });
const PRIZE = 'contests/open/prizes/p3', PIC = 'contests/open/prizePhotos/p3';
const seedPhoto = (prize = {}, waiting = {}) => env.withSecurityRulesDisabled(async c => {
  await setDoc(d(c.firestore(), PRIZE), { title: 'Winch', sponsorId: 'sp1', photo: '', ...prize });
  if (waiting) await setDoc(d(c.firestore(), PIC), pic(waiting));
  await setDoc(d(c.firestore(), 'members/photos@example.com__comp1'), rec('photos@example.com', 'comp1', 'moderator', ['prizephotos']));
});
const photoMod = { uid: 'photomod1', email: 'photos@example.com' };

test('prize photos: a sponsor sends one for their own unawarded prize, and it stays private', async () => {
  await seedPhoto({}, null);
  const s = as(users.sponsor);
  await assertSucceeds(setDoc(d(s, PIC), pic()));
  await assertSucceeds(setDoc(d(s, PIC), pic({ vary: true, at: NOW + 1 })));   // replace the waiting one
  await assertSucceeds(getDocs(query(collection(s, 'contests/open/prizePhotos'), where('sid', '==', 'sp1'))));
  await assertFails(getDocs(query(collection(s, 'contests/open/prizePhotos'), where('sid', '==', 'sp2'))));
  for (const bad of [{ state: 'approved' }, { ok: false }, { by: 'someone' }, { sid: 'sp2' }, { photo: 'https://example.com/a.jpg' }, { photo: 'data:image/svg+xml;base64,AAAA' }, { photo: JPG + 'A'.repeat(200000) }, { extra: 1 }])
    await assertFails(setDoc(d(s, PIC), pic(bad)));
  await assertFails(setDoc(d(s, 'contests/open/prizePhotos/p1'), pic()));   // already won
  await assertFails(setDoc(d(s, 'contests/open/prizePhotos/p2'), pic()));   // another sponsor's
  await assertFails(setDoc(d(s, 'contests/open/prizePhotos/nope'), pic()));
  await assertFails(setDoc(d(as(users.sponsor, false), PIC), pic()));   // email not verified
  await assertFails(updateDoc(d(s, PRIZE), { photo: JPG }));   // never straight onto the public prize
  await assertFails(updateDoc(d(s, PRIZE), { photo: JPG, photoBy: 'sponsor', photoVary: true }));
  for (const u of [users.driver, users.head]) { await assertFails(getDoc(d(as(u), PIC))); await assertFails(setDoc(d(as(u), PIC), pic({ by: u.uid }))); }
  await assertFails(getDoc(d(env.unauthenticatedContext().firestore(), PIC)));
});
test('prize photos: organizers and moderators with the photo job approve or decline; nobody else', async () => {
  const approve = (db, extra = {}) => { const b = writeBatch(db); b.update(d(db, PRIZE), { photo: JPG, photoBy: 'sponsor', photoVary: false, ...extra }); b.delete(d(db, PIC)); return b.commit(); };
  // The way the app does it: check and save in one transaction.
  const approveTx = db => runTransaction(db, async tx => { await tx.get(d(db, PRIZE)); const w = (await tx.get(d(db, PIC))).data(); tx.update(d(db, PRIZE), { photo: w.photo, photoBy: 'sponsor', photoVary: w.vary }); tx.delete(d(db, PIC)); });
  for (const u of [photoMod, users.mod]) { await seedPhoto(); await assertSucceeds(approveTx(as(u))); await assertSucceeds(getDoc(d(as(u), PIC))); }
  await seedPhoto();
  await assertFails(updateDoc(d(as(users.head), PIC), { state: 'declined', reason: 'Wrong item' })); await assertFails(approve(as(users.head)));
  await assertFails(updateDoc(d(as(users.sponsor), PIC), { state: 'declined', reason: 'Wrong item' }));
  const m = as(photoMod);
  await assertSucceeds(getDocs(collection(m, 'contests/open/prizePhotos')));
  await assertFails(updateDoc(d(m, PIC), { photo: 'data:image/jpeg;base64,BBBB' }));
  await assertFails(approve(m, { photo: 'data:image/jpeg;base64,BBBB' }));   // only what the sponsor sent
  await assertFails(approve(m, { photoVary: true })); await assertFails(approve(m, { title: 'Better' }));
  await assertSucceeds(approve(m));
  await assertFails(updateDoc(d(m, PRIZE), { photo: '', photoBy: 'sponsor', photoVary: false }));   // taking one down is for organizers
  await assertSucceeds(updateDoc(d(as(users.mod), PRIZE), { photo: '', photoBy: '', photoVary: false }));
  await seedPhoto(); await assertSucceeds(updateDoc(d(m, PIC), { state: 'declined', reason: 'Wrong item' }));
  await assertFails(approve(m));   // a declined photo can't go up
  await assertSucceeds(setDoc(d(as(users.sponsor), PIC), pic({ at: NOW + 5 })));   // the sponsor can send another
  await seedPhoto({ winner: { uid: 'driver1' } });
  await assertFails(approve(m)); await assertSucceeds(approve(as(users.mod)));   // awarded: organizers only
});
test('prize photos: a sponsor can take back a waiting photo or take down their approved one, until it is won', async () => {
  const off = { photo: '', photoBy: '', photoVary: false }, s = as(users.sponsor);
  await seedPhoto({ photo: JPG, photoBy: 'sponsor', photoVary: false });
  await assertFails(deleteDoc(d(as(users.driver), PIC))); await assertSucceeds(deleteDoc(d(s, PIC)));
  await assertFails(updateDoc(d(s, PRIZE), { ...off, title: 'x' }));
  await assertSucceeds(updateDoc(d(s, PRIZE), off));
  await seedPhoto({ photo: JPG }); await assertFails(updateDoc(d(s, PRIZE), off));   // the organizer's own photo
  await seedPhoto({ photo: JPG, photoBy: 'sponsor', winner: { uid: 'driver1' } }); await assertFails(updateDoc(d(s, PRIZE), off));
});
test('prize photos: sponsors stop 24 hours before the first day starts; approving and removing go on', async () => {
  const starts = ms => env.withSecurityRulesDisabled(c => updateDoc(d(c.firestore(), 'contests/open'), { liveWins: [Date.now() + ms - 36e5, Date.now() + ms + 9 * 36e5] }));
  const s = as(users.sponsor);
  await seedPhoto({ photo: JPG, photoBy: 'sponsor', photoVary: false });
  await starts(24 * 36e5 + 6e5); await assertSucceeds(setDoc(d(s, PIC), pic()));
  await starts(24 * 36e5 - 6e5); await assertFails(setDoc(d(s, PIC), pic({ at: NOW + 9 })));
  await assertSucceeds(updateDoc(d(as(photoMod), PIC), { state: 'declined', reason: 'Blurry' }));
  await assertSucceeds(updateDoc(d(s, PRIZE), { photo: '', photoBy: '', photoVary: false }));
});
test('activity log: a sponsor adds lines about their photos only', async () => {
  const line = (act, by = 'sponsor1') => ({ by, byName: 'Acme', act, what: 'sent a photo', at: NOW }), s = as(users.sponsor);
  await assertSucceeds(addDoc(collection(s, 'contests/open/activity'), line('prizephoto')));
  await assertFails(addDoc(collection(s, 'contests/open/activity'), line('paid')));
  await assertFails(addDoc(collection(s, 'contests/open/activity'), line('prizephoto', 'admin1')));
  await assertFails(addDoc(collection(as(users.stranger), 'contests/open/activity'), line('prizephoto', users.stranger.uid)));
});

test('shipping: the winner writes their own address; staff read it', async () => {
  const addr = { name: 'Pat', line1: '1 Main St', city: 'Town', state: 'TX', zip: '75001', at: NOW };
  await assertSucceeds(setDoc(d(as(users.driver), 'contests/open/shipping/driver1'), addr));
  await assertFails(setDoc(d(as(users.driver), 'contests/open/shipping/driver1'), { ...addr, phone: '555' }));
  await assertFails(setDoc(d(as(users.driver2), 'contests/open/shipping/driver1'), addr));
  await assertFails(getDoc(d(as(users.driver2), 'contests/open/shipping/driver1')));
  await assertFails(getDoc(d(as(users.sponsor), 'contests/open/shipping/driver1')));
  await assertSucceeds(getDoc(d(as(users.mod), 'contests/open/shipping/driver1')));
});

test('perks: only checked-in drivers and staff see discount codes', async () => {
  await assertFails(getDoc(d(as(users.driver), 'contests/open/perks/x')));
  await assertFails(getDoc(d(as(users.driver2), 'contests/open/perks/x')));
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), 'contests/open/entries/driver1'), { present: true }));
  await assertSucceeds(getDoc(d(as(users.driver), 'contests/open/perks/x')));
  await assertFails(setDoc(d(as(users.driver), 'contests/open/perks/y'), { code: 'FREE' }));
});

test('push: only you and staff can read your phone alert addresses', async () => {
  await assertSucceeds(setDoc(d(as(users.driver), 'contests/open/push/driver1'), { subs: { a: {} }, email: users.driver.email }));
  await assertFails(setDoc(d(as(users.driver), 'contests/open/push/driver1'), { subs: {}, email: 'other@example.com' }));
  await assertFails(getDoc(d(as(users.driver2), 'contests/open/push/driver1')));
  await assertFails(setDoc(d(as(users.driver2), 'contests/open/push/driver1'), { subs: {} }));
});

// ---------------------------------------------------------------- garage and profiles
test('garage: profiles, trucks and saved addresses belong to their owner only', async () => {
  const me = as(users.driver), them = as(users.driver2);
  for (const p of ['profiles/driver1', 'profiles/driver1/cars/t1', 'profiles/driver1/private/address']) {
    await assertSucceeds(getDoc(d(me, p)));
    await assertFails(getDoc(d(them, p)));
    await assertFails(getDoc(d(as(users.admin), p)));
    await assertFails(getDoc(d(anon(), p)));
  }
  await assertFails(setDoc(d(them, 'profiles/driver1/cars/t2'), { name: 'Mine now', ts: NOW }));
  await assertFails(deleteDoc(d(them, 'profiles/driver1/cars/t1')));
  await assertFails(setDoc(d(them, 'profiles/driver1/private/address'), { line1: 'x' }));
});

test('driver cards: anyone with the link reads one, nobody lists them, only its driver writes it', async () => {
  const me = as(users.driver), them = as(users.driver2), id = 'driverCards/abcdefgh12345678', card = { uid: 'driver1', name: 'Pat D.', stats: { events: 2, runs: 3, wins: 1, podiums: 2, beat: 5, others: 9 }, badges: ['First Crawl'], trophies: [] };
  await assertSucceeds(setDoc(d(me, id), card));
  await assertSucceeds(getDoc(d(anon(), id)));
  await assertFails(getDocs(collection(anon(), 'driverCards')), 'no listing');
  await assertFails(getDocs(collection(me, 'driverCards')), 'no listing');
  await assertFails(setDoc(d(them, id), { ...card, uid: 'driver2' }), 'can\'t take over a card');
  await assertFails(setDoc(d(them, 'driverCards/zzzzzzzz12345678'), card), 'can\'t make one for somebody else');
  await assertFails(setDoc(d(anon(), 'driverCards/zzzzzzzz12345678'), card));
  await assertFails(setDoc(d(me, 'driverCards/short'), card), 'ids can\'t be guessable');
  await assertFails(setDoc(d(me, id), { ...card, email: 'a@b.c' }), 'only what the card shows');
  await assertFails(setDoc(d(me, id), { ...card, stats: { ...card.stats, penalties: 3 } }));
  await assertFails(setDoc(d(me, id), { ...card, name: 'x'.repeat(61) }));
  await assertFails(deleteDoc(d(them, id)));
  await assertSucceeds(deleteDoc(d(me, id)));
  await assertSucceeds(setDoc(d(me, id), card));
  await assertSucceeds(deleteDoc(d(as(users.admin), id)));
});
test('truck cards: anyone with the link reads one, nobody lists them, only its driver writes it', async () => {
  const me = as(users.driver), them = as(users.driver2), id = 'truckCards/abcdefgh12345678', card = { uid: 'driver1', by: 'Pat D.', name: 'Bronco', number: '27', model: 'Axial SCX24', scale: '1/24', build: 'modified', notes: 'Brass knuckles', photo: 'data:image/jpeg;base64,AA' };
  await assertSucceeds(setDoc(d(me, id), card));
  await assertSucceeds(getDoc(d(anon(), id)));
  await assertFails(getDocs(collection(anon(), 'truckCards')), 'no listing');
  await assertFails(getDocs(collection(me, 'truckCards')), 'no listing');
  await assertFails(setDoc(d(them, id), { ...card, uid: 'driver2' }), 'can\'t take over a card');
  await assertFails(setDoc(d(them, 'truckCards/zzzzzzzz12345678'), card), 'can\'t make one for somebody else');
  await assertFails(setDoc(d(anon(), 'truckCards/zzzzzzzz12345678'), card));
  await assertFails(setDoc(d(me, 'truckCards/short'), card), 'ids can\'t be guessable');
  await assertFails(setDoc(d(me, id), { ...card, pedigree: [] }), 'only what the card shows');
  await assertFails(setDoc(d(me, id), { ...card, notes: 'x'.repeat(601) }));
  await assertFails(setDoc(d(me, id), { ...card, photo: 'https://example.com/a.png' }), 'only a photo saved in the garage');
  await assertFails(deleteDoc(d(them, id)));
  await assertSucceeds(setDoc(d(me, id), { uid: 'driver1', name: 'Bronco' }));
  await assertSucceeds(deleteDoc(d(me, id)));
  await assertSucceeds(setDoc(d(me, id), card));
  await assertSucceeds(deleteDoc(d(as(users.admin), id)));
});
test('rivals: one asks, only the other can accept, only those two can read it', async () => {
  const a = as(users.driver), b = as(users.driver2), id = 'rivals/driver1~driver2', back = 'rivals/driver2~driver1', ask = { from: 'driver1', to: 'driver2', status: 'asked', at: NOW };
  await assertFails(setDoc(d(a, id), { ...ask, status: 'on' }), 'can\'t accept for them');
  await assertFails(setDoc(d(b, id), ask), 'can\'t ask as somebody else');
  await assertFails(setDoc(d(a, 'rivals/x'), ask), 'one request per pair');
  await assertFails(setDoc(d(a, id), { ...ask, name: 'Pat' }), 'no extra fields');
  await assertFails(setDoc(d(a, 'rivals/driver1~driver1'), { ...ask, to: 'driver1' }));
  await assertSucceeds(setDoc(d(a, id), ask));
  await assertSucceeds(getDoc(d(b, id)));
  await assertSucceeds(getDocs(query(collection(b, 'rivals'), where('to', '==', 'driver2'))));
  await assertFails(getDocs(collection(b, 'rivals')), 'no listing');
  await assertFails(getDoc(d(anon(), id)));
  await assertFails(getDoc(d(as(users.mod), id)), 'organizers can\'t see rivals');
  await assertFails(setDoc(d(b, back), { ...ask, from: 'driver2', to: 'driver1' }), 'not twice');
  await assertFails(updateDoc(d(a, id), { status: 'on' }), 'the asker can\'t accept');
  await assertFails(updateDoc(d(b, id), { status: 'on', at: 1 }));
  await assertSucceeds(updateDoc(d(b, id), { status: 'declined' }));
  await assertFails(deleteDoc(d(a, id)), 'can\'t clear a no and ask again');
  await assertFails(updateDoc(d(b, id), { status: 'on' }));
  await assertSucceeds(deleteDoc(d(b, id)));
  await assertSucceeds(setDoc(d(a, id), ask));
  await assertSucceeds(updateDoc(d(b, id), { status: 'on' }));
  await assertSucceeds(deleteDoc(d(a, id)));
});
test('judge bars: the event team writes them, judges read them', async () => {
  const p = 'contests/open/judgeBars/all', bars = { j: { judge1: { r1: 'family' } }, at: NOW };
  await assertSucceeds(setDoc(d(as(users.mod), p), bars));
  await assertSucceeds(getDoc(d(as(users.judge), p)));
  await assertFails(setDoc(d(as(users.judge), p), { j: {}, at: NOW }), 'a judge can\'t clear them');
  await assertFails(deleteDoc(d(as(users.judge), p)));
  await assertFails(getDoc(d(as(users.driver), p)));
  await assertFails(getDoc(d(anon(), p)));
  await assertFails(setDoc(d(as(users.otherMod), p), bars), 'not another competition');
  await assertFails(setDoc(d(as(users.mod), p), { ...bars, names: [] }), 'no extra fields');
  await assertSucceeds(deleteDoc(d(as(users.mod), p)));
});
test('judge rivals: a judge shares their own list with the event team only', async () => {
  const p = 'contests/open/judgeRivals/judge1', list = { uids: ['driver1'], at: NOW }, j = as(users.judge);
  await assertSucceeds(getDoc(d(j, p)));
  await assertSucceeds(setDoc(d(j, p), list));
  await assertSucceeds(setDoc(d(j, p), { uids: [], at: NOW }));
  await assertFails(setDoc(d(j, p), { ...list, name: 'Pat' }), 'no extra fields');
  await assertFails(setDoc(d(j, p), { ...list, uids: 'driver1' }));
  await assertFails(setDoc(d(j, 'contests/open/judgeRivals/judge2'), list), 'only your own');
  await assertFails(setDoc(d(as(users.driver), 'contests/open/judgeRivals/driver1'), list), 'judges only');
  await assertFails(getDoc(d(as(users.judge2), p)), 'not other judges');
  await assertFails(getDoc(d(as(users.driver), p)));
  await assertFails(getDoc(d(anon(), p)));
  await assertSucceeds(getDocs(collection(as(users.mod), 'contests/open/judgeRivals')));
  await assertFails(getDoc(d(as(users.otherMod), p)), 'not another competition');
  await assertSucceeds(deleteDoc(d(as(users.mod), p)));
});
test('garage: profile and truck fields are limited', async () => {
  const me = as(users.driver);
  await assertSucceeds(setDoc(d(me, 'profiles/driver1'), { first: 'Pat', last: 'D', carNumber: '7', updatedAt: NOW }));
  await assertFails(setDoc(d(me, 'profiles/driver1'), { first: 'Pat', carNumber: '12345' }));
  await assertFails(setDoc(d(me, 'profiles/driver1'), { first: 'Pat', carNumber: '0' }), 'no 0');
  await assertFails(setDoc(d(me, 'profiles/driver1'), { first: 'Pat', carNumber: '07' }), 'no leading zero');
  await assertFails(setDoc(d(me, 'profiles/driver1'), { first: 'Pat', carNumber: 'A1' }), 'digits only');
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t3'), { name: 'Big', number: '666', ts: NOW }), '666 is not allowed');
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t3'), { name: 'Big', number: '1000', ts: NOW }));
  await assertSucceeds(setDoc(d(me, 'profiles/driver1/cars/t3'), { name: 'Big', number: '999', ts: NOW }));
  await assertFails(setDoc(d(me, 'profiles/driver1'), { first: 'Pat', birthday: '2015-01-01' }));
  // Youth drivers' permanent ids: nickname only, at most 12.
  await assertSucceeds(setDoc(d(me, 'profiles/driver1'), { first: 'Pat', kids: [{ id: 'yabc', nick: 'Mia' }] }));
  await assertFails(setDoc(d(me, 'profiles/driver1'), { first: 'Pat', kids: Array.from({ length: 13 }, (_, i) => ({ id: 'y' + i, nick: 'K' + i })) }));
  const car = { name: 'Red truck', number: '7', scale: '1/18', model: 'TRX-4M', ts: NOW };
  await assertSucceeds(setDoc(d(me, 'profiles/driver1/cars/t2'), car));
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t3'), { ...car, name: 'x'.repeat(41) }));
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t3'), { ...car, number: '12345' }));
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t3'), { ...car, owner: 'driver2' }));
  const listed = { ...car, brand: 'Axial', kit: 'SCX24', body: 'Bronco', typed: false };
  await assertSucceeds(setDoc(d(me, 'profiles/driver1/cars/t2'), listed));
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t2'), { ...listed, brand: 'x'.repeat(41) }));
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t2'), { ...listed, kit: 'x'.repeat(61) }));
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t2'), { ...listed, body: 'x'.repeat(61) }));
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t2'), { ...listed, typed: 'no' }));
  for (const build of ['', 'stock', 'modified', 'unsure']) await assertSucceeds(setDoc(d(me, 'profiles/driver1/cars/t2'), { ...listed, build }));
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t2'), { ...listed, build: 'fast' }));
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t3'), { ...car, photo: 'x'.repeat(300001) }));
});

test('show and shine: a registered driver adds their own truck, not while voting is open', async () => {
  const ss = { uid: 'driver1', display: 'Pat', carName: 'Blue', scale: '1/24', at: NOW };
  await assertSucceeds(setDoc(d(as(users.driver), 'contests/open/ssEntries/driver1'), ss));
  await assertSucceeds(setDoc(d(as(users.driver), 'contests/open/ssEntries/driver1'), { ...ss, model: 'Axial SCX24 Bronco' }));
  await assertFails(setDoc(d(as(users.driver), 'contests/open/ssEntries/driver1'), { ...ss, model: 'x'.repeat(81) }));
  await assertFails(setDoc(d(as(users.driver2), 'contests/open/ssEntries/driver2'), { ...ss, uid: 'driver2' }));
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), 'contests/open'), { vote: { state: 'open', round: 1 } }));
  await assertFails(setDoc(d(as(users.driver), 'contests/open/ssEntries/driver1'), { ...ss, carName: 'Changed' }));
  const ballot = { round: 1, device: 'dev1', voter: 'Kid', withUids: [], votes: { '1/24': 'driver1' }, at: NOW };
  await assertSucceeds(setDoc(d(anon(), 'contests/open/ballots/b1'), ballot));
  await assertFails(setDoc(d(anon(), 'contests/open/ballots/b2'), { ...ballot, round: 2 }));
  await assertFails(getDoc(d(anon(), 'contests/open/ballots/b1')));
});

// ---------------------------------------------------------------- team records
const rec = (email, compId, role, perms = [], extra = {}) => ({ email, compId, role, perms, events: [], until: 0, name: '', addedBy: 'x', at: NOW, ...extra });
test('team: only admins make or change organizers; organizers manage their own moderators', async () => {
  const org = as(users.mod), admin = as(users.admin);
  await assertSucceeds(setDoc(d(admin, 'members/new@example.com__comp1'), rec('new@example.com', 'comp1', 'organizer')));
  await assertFails(setDoc(d(org, 'members/pal@example.com__comp1'), rec('pal@example.com', 'comp1', 'organizer')));
  await assertSucceeds(setDoc(d(org, 'members/pal@example.com__comp1'), rec('pal@example.com', 'comp1', 'moderator', ['present'])));
  await assertFails(updateDoc(d(org, 'members/pal@example.com__comp1'), { role: 'organizer' }), 'no promoting');
  await assertFails(updateDoc(d(org, 'members/mod@example.com__comp1'), { name: 'me' }), 'organizer records are admin-only');
  await assertFails(deleteDoc(d(org, 'members/othermod@example.com__comp2')));
  await assertFails(setDoc(d(org, 'members/pal@example.com__comp2'), rec('pal@example.com', 'comp2', 'moderator')), 'other competition');
  await assertFails(setDoc(d(org, 'members/x@example.com__comp1'), rec('y@example.com', 'comp1', 'moderator')), 'id must match');
  await assertFails(setDoc(d(org, 'members/z@example.com__comp1'), { ...rec('z@example.com', 'comp1', 'moderator'), bonus: 1 }));
  // A moderator can read their own record but not change it or anyone else's.
  await assertSucceeds(getDoc(d(as(users.desk), 'members/desk@example.com__comp1')));
  await assertFails(updateDoc(d(as(users.desk), 'members/desk@example.com__comp1'), { perms: ALL_PERMS }));
  await assertFails(getDoc(d(as(users.desk), 'members/marshal@example.com__comp1')));
  await assertFails(getDoc(d(as(users.stranger), 'members/desk@example.com__comp1')));
  await assertSucceeds(deleteDoc(d(org, 'members/desk@example.com__comp1')));
});

test('team: moderators never get organizer powers', async () => {
  for (const u of [users.desk, users.head]) {
    const m = as(u);
    await assertFails(setDoc(d(m, 'contests/new9'), { compId: 'comp1', name: 'New' }));
    await assertFails(updateDoc(d(m, 'contests/open'), { name: 'Renamed' }));
    await assertFails(deleteDoc(d(m, 'contests/closed')));
    await assertFails(updateDoc(d(m, 'competitions/comp1'), { name: 'x' }));
    await assertFails(setDoc(d(m, 'competitions/comp1/sponsors/s9'), { name: 'Acme' }));
    await assertFails(getDoc(d(m, 'contests/open/prizeCosts/p1')));
    await assertFails(getDoc(d(m, 'contests/open/shipping/driver1')));
    await assertFails(deleteDoc(d(m, 'contests/open/entries/driver1')));
    await assertFails(getDoc(d(m, 'plans/comp1')));
  }
});

test('team: check-in desk marks present, ticks tech, takes payments and adds walk-ups', async () => {
  const m = as(users.desk), e = 'contests/open/entries/driver1';
  await assertSucceeds(getDoc(d(m, e)));
  await assertSucceeds(updateDoc(d(m, e), { present: true, perkMailed: NOW }));
  await assertFails(updateDoc(d(m, 'contests/open'), { prizeFinal: { k1: NOW } }), 'no prizes job');
  const pay = { method: 'Cash', amount: 10, at: NOW, by: 'desk@example.com' };
  await assertSucceeds(updateDoc(d(m, e), { payments: [pay] }));
  await assertSucceeds(updateDoc(d(m, e), { payments: [pay, { ...pay, amount: 5 }] }), 'adding a second payment');
  await assertFails(updateDoc(d(m, e), { payments: [{ ...pay, amount: 1 }] }), 'changing a payment needs undo');
  await assertFails(updateDoc(d(m, e), { payments: null }), 'clearing payments needs undo');
  await assertFails(updateDoc(d(m, e), { free: 1 }), 'free entries are a separate job');
  await assertFails(updateDoc(d(m, e), { name: 'Someone Else' }));
  await assertSucceeds(updateDoc(d(m, e), { counts: { c18: 2 } }), 'walk-up job edits classes');
  await assertSucceeds(updateDoc(d(m, 'contests/open/runs/r3'), { present: true, tech: true, paid: true, seq: NOW }));
  await assertFails(updateDoc(d(m, 'contests/open/runs/r1'), { paid: false }), 'unticking paid needs undo');
  await assertFails(updateDoc(d(m, 'contests/open/runs/r3'), { state: 'called' }), 'moving runs along is not check-in');
  await assertSucceeds(setDoc(d(m, 'contests/open/runs/r9'), { uid: 'driver1', classId: 'c18', k: 1, display: 'Pat D.', present: true, tech: false, paid: false, state: 'waiting', seq: NOW }));
  await assertFails(setDoc(d(m, 'contests/open/runs/r8'), { uid: 'driver1', classId: 'c18', k: 2, display: 'Pat D.', present: true, tech: false, paid: false, state: 'done', seq: NOW }));
  // The run the app writes when someone is marked present, with the youth driver's id.
  await assertSucceeds(setDoc(d(m, 'contests/open/runs/r10'), { uid: 'driver1', classId: 'c18', courseId: 'c1', k: 2, kid: 0, kidId: 'yabc', young: true, display: 'Mia (Pat D.)', carNumber: '7', carId: 't1', carName: 'Red', present: true, tech: false, paid: false, state: 'waiting', seq: NOW }));
  // Moving an entry to another class: whose entry it is, its truck and its run change together.
  const mv = writeBatch(m);
  mv.update(d(m, e), { counts: { m18: 1 }, self: { m18: 1 }, kidCounts: {}, cars: {}, carsFor: { m18: { s0: { id: 't1', name: 'Red', number: '7', build: 'modified', scale: '1/18', moved: true } } } });
  mv.delete(d(m, 'contests/open/runs/r10'));
  mv.set(d(m, 'contests/open/runs/r11'), { uid: 'driver1', classId: 'm18', courseId: 'c1', k: 0, kid: null, kidId: '', young: false, display: 'Pat D.', carNumber: '7', carId: 't1', carName: 'Red', present: true, tech: false, paid: true, state: 'waiting', seq: NOW });
  await assertSucceeds(mv.commit());
  const walk = { uid: 'walk-abc123', name: 'Jamie Smith', email: '', heard: 'Walk-in', judge: 'no', adult: true, young: 0, counts: {}, ack: true, ts: NOW, present: false, free: 0 };
  await assertSucceeds(setDoc(d(m, 'contests/open/entries/walk-abc123'), walk));
  await assertFails(setDoc(d(m, 'contests/open/entries/driver2'), walk), 'only walk-up ids');
  await assertFails(getDoc(d(m, 'contests/open/private/judging')), 'no judge PIN');
  await assertFails(updateDoc(d(m, 'contests/open/scores/r2'), { total: 1 }));
});

test('team: course marshal seats judges, sees the PIN and runs the line, but not check-in or money', async () => {
  const m = as(users.marshal);
  await assertSucceeds(getDoc(d(m, 'contests/open/private/judging')));
  await assertFails(setDoc(d(m, 'contests/open/private/judging'), { pin: '0000' }));
  await assertSucceeds(setDoc(d(m, 'contests/open/seats/c1'), { lead: 'judge1', second: 'judge2' }));
  await assertSucceeds(updateDoc(d(m, 'contests/open/judges/judge2'), { off: true }));
  await assertSucceeds(updateDoc(d(m, 'contests/open/runs/r3'), { state: 'called', seq: NOW }));
  await assertSucceeds(deleteDoc(d(m, 'contests/open/runs/r3')));
  await assertFails(updateDoc(d(m, 'contests/open/runs/r1'), { paid: false }));
  await assertFails(updateDoc(d(m, 'contests/open/runs/r1'), { tech: false }));
  await assertFails(updateDoc(d(m, 'contests/open/entries/driver1'), { present: true }));
  await assertSucceeds(getDoc(d(m, 'contests/open/push/driver1')), 'calling drivers sends alerts');
  await assertFails(updateDoc(d(m, 'contests/open/scores/r2'), { total: 1 }));
});

test('team: head judge edits finished scores and settles disputes; prizes, voting and announcements by switch', async () => {
  const m = as(users.head);
  await assertSucceeds(updateDoc(d(m, 'contests/open/scores/r2'), { total: 4, edited: true, history: [] }));
  await assertSucceeds(getDoc(d(m, 'contests/open/audit/a1')));
  await assertSucceeds(setDoc(d(m, 'contests/open/disputes/x1'), { runId: 'r2', note: 'gate' }));
  await assertSucceeds(updateDoc(d(m, 'contests/open/entries/driver1'), { payments: null }), 'undo payments');
  await assertSucceeds(updateDoc(d(m, 'contests/open/entries/driver1'), { free: 1 }));
  await assertSucceeds(updateDoc(d(m, 'contests/open'), { vote: { state: 'open', round: 1 } }));
  await assertFails(updateDoc(d(m, 'contests/open'), { vote: { state: 'open', round: 1 }, name: 'x' }));
  await assertSucceeds(updateDoc(d(m, 'contests/open'), { prizeFinal: { k1: NOW } }), 'Results are final');
  await assertSucceeds(updateDoc(d(m, 'contests/open'), { prizeFinal: { k1: null }, prizeSkip: { k1: ['r2'] } }), 'reopen, give to next place');
  await assertSucceeds(updateDoc(d(m, 'contests/open'), { recap: { from: 0, runs: 1 } }), 'the recap for Home');
  await assertFails(updateDoc(d(m, 'contests/open'), { prizeFinal: { k1: NOW }, prizeShowValue: true }));
  await assertSucceeds(updateDoc(d(m, 'contests/open/prizes/p2'), { winner: { uid: 'driver1' }, handoff: 'given', handoffAt: NOW }));
  await assertFails(updateDoc(d(m, 'contests/open/prizes/p2'), { title: 'Bigger prize' }));
  await assertSucceeds(setDoc(d(m, 'contests/open/private/raffle'), { tickets: [], draws: [] }));
  await assertSucceeds(getDoc(d(m, 'contests/open/push/driver1')));
  await assertFails(getDoc(d(m, 'contests/open/private/judging')));
  await assertFails(setDoc(d(m, 'contests/open/seats/c1'), { lead: 'judge1' }));
});

test('team: access ends on its date and can be limited to chosen events', async () => {
  await assertFails(getDoc(d(as(users.expired), 'contests/open/entries/driver1')));
  await assertFails(updateDoc(d(as(users.expired), 'contests/open/entries/driver1'), { present: true }));
  await assertFails(getDoc(d(as(users.scoped), 'contests/open/entries/driver1')), 'not picked');
  await assertSucceeds(getDoc(d(as(users.scoped), 'contests/closed/entries/driver1')));
  await assertSucceeds(updateDoc(d(as(users.scoped), 'contests/closed/entries/driver1'), { present: true }));
  await assertFails(getDoc(d(as(users.desk, false), 'contests/open/entries/driver1')), 'needs a verified email');
});

test('team: activity log is add-only, in your own name', async () => {
  const line = { by: 'desk1', byName: 'Desk', act: 'present', what: 'Pat Driver marked present', at: NOW };
  await assertSucceeds(setDoc(d(as(users.desk), 'contests/open/activity/l1'), line));
  await assertFails(setDoc(d(as(users.desk), 'contests/open/activity/l2'), { ...line, by: 'mod1' }));
  await assertFails(setDoc(d(as(users.driver), 'contests/open/activity/l3'), { ...line, by: 'driver1' }));
  await assertFails(getDoc(d(as(users.desk), 'contests/open/activity/l1')), 'organizers read it');
  await assertSucceeds(getDoc(d(as(users.mod), 'contests/open/activity/l1')));
  await assertFails(updateDoc(d(as(users.mod), 'contests/open/activity/l1'), { what: 'edited' }));
  await assertFails(deleteDoc(d(as(users.admin), 'contests/open/activity/l1')));
});

test('plans: admins set them; organizers read their own; a lapsed plan blocks new events only', async () => {
  await assertSucceeds(setDoc(d(as(users.admin), 'plans/comp1'), { tier: 'beta', kind: 'beta', status: 'active' }));
  await assertFails(setDoc(d(as(users.mod), 'plans/comp1'), { tier: 'major', status: 'active' }));
  await assertSucceeds(getDoc(d(as(users.mod), 'plans/comp1')));
  await assertFails(getDoc(d(as(users.mod), 'plans/comp2')));
  await assertSucceeds(setDoc(d(as(users.mod), 'contests/n1'), { compId: 'comp1', name: 'New' }));
  await assertSucceeds(updateDoc(d(as(users.admin), 'plans/comp1'), { status: 'lapsed' }));
  await assertFails(setDoc(d(as(users.mod), 'contests/n2'), { compId: 'comp1', name: 'New' }));
  await assertSucceeds(updateDoc(d(as(users.mod), 'contests/open'), { name: 'Still editable' }));
  await assertSucceeds(getDoc(d(as(users.stranger), 'config/tiers')));
  await assertFails(getDoc(d(anon(), 'config/tiers')));
  await assertFails(setDoc(d(as(users.mod), 'config/tiers'), { list: [] }));
});

test('applications: an organizer can ask for a co-organizer for their own competition', async () => {
  const req = { kind: 'coorg', compId: 'comp1', compName: 'Mini Rock Rumble', inviteEmail: 'pal@example.com', uid: 'mod1', email: users.mod.email, status: 'pending' };
  await assertSucceeds(setDoc(d(as(users.mod), 'applications/c1'), req));
  await assertFails(setDoc(d(as(users.mod), 'applications/c2'), { ...req, compId: 'comp2' }));
  await assertFails(setDoc(d(as(users.desk), 'applications/c3'), { ...req, uid: 'desk1', email: users.desk.email }));
});

// ---------------------------------------------------------------- misc
test('bugs: anyone files one; only admins read them', async () => {
  const bug = { msg: 'Timer froze', expected: 'It runs', severity: 'broken', email: '', ctx: {}, ts: NOW, status: 'new', uid: '' };
  await assertSucceeds(setDoc(d(anon(), 'bugs/b2'), bug));
  await assertFails(setDoc(d(anon(), 'bugs/b3'), { ...bug, status: 'fixed' }));
  await assertFails(getDoc(d(as(users.mod), 'bugs/b1')));
  await assertSucceeds(getDoc(d(as(users.admin), 'bugs/b1')));
});

test('applications: you create your own as pending; only admins decide', async () => {
  const app = { uid: 'stranger1', email: users.stranger.email, status: 'pending', compName: 'New Series' };
  await assertSucceeds(setDoc(d(as(users.stranger), 'applications/a1'), app));
  await assertFails(setDoc(d(as(users.stranger), 'applications/a2'), { ...app, status: 'approved' }));
  await assertFails(updateDoc(d(as(users.stranger), 'applications/a1'), { status: 'approved' }));
  await assertSucceeds(updateDoc(d(as(users.admin), 'applications/a1'), { status: 'approved' }));
});

test('competition hours: moderators reach phone alerts only inside the event\'s liveWins; organizers any time', async () => {
  const setWins = w => env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), 'contests/open'), { liveWins: w }));
  const H = 3600e3;
  await setWins([Date.now() - 5 * H, Date.now() - 4 * H]);   // that day is over
  await assertFails(getDoc(d(as(users.marshal), 'contests/open/push/driver1')), 'calls job, after hours');
  await assertFails(getDoc(d(as(users.head), 'contests/open/push/driver1')), 'announce job, after hours');
  await assertSucceeds(getDoc(d(as(users.mod), 'contests/open/push/driver1')), 'organizer, any time');
  await assertSucceeds(getDoc(d(as(users.driver), 'contests/open/push/driver1')), 'drivers read their own');
  await setWins([Date.now() - 30 * H, Date.now() - 29 * H, Date.now() - H, Date.now() + H]);   // second day, now
  await assertSucceeds(getDoc(d(as(users.marshal), 'contests/open/push/driver1')), 'inside the 2nd window');
  await setWins(null);   // no dates: no limit
  await assertSucceeds(getDoc(d(as(users.marshal), 'contests/open/push/driver1')));
});

test('car numbers: drivers claim a free number for themselves; holders and organizers manage it', async () => {
  const me = as(users.driver), them = as(users.driver2), org = as(users.mod), rec = (extra = {}) => ({ compId: 'comp1', classId: 'cc-a', num: '7', uid: 'driver1', holder: 'driver1#self', name: 'Pat D.', at: NOW, lastAt: NOW, ...extra });
  await assertSucceeds(setDoc(d(me, 'numbers/comp1~cc-a~7'), rec()));
  await assertSucceeds(getDoc(d(anon(), 'numbers/comp1~cc-a~7')));
  await assertSucceeds(setDoc(d(me, 'numbers/comp1~cc-a~8'), rec({ num: '8', holder: 'driver1#kid:abc' })), 'for their youth driver');
  await assertFails(setDoc(d(me, 'numbers/comp1~cc-a~666'), rec({ num: '666' })), '666 is not allowed');
  await assertFails(setDoc(d(them, 'numbers/comp1~cc-a~9'), rec({ num: '9' })), 'not for someone else');
  await assertFails(setDoc(d(me, 'numbers/comp1~cc-a~10'), rec({ num: '11' })), 'id must match');
  await assertFails(setDoc(d(me, 'numbers/comp1~cc-a~0'), rec({ num: '0' })));
  await assertFails(setDoc(d(me, 'numbers/comp1~cc-a~12'), rec({ num: '12', holder: 'driver2#self' })), 'holder must be theirs');
  await assertSucceeds(updateDoc(d(me, 'numbers/comp1~cc-a~7'), { lastAt: NOW + 1 }));
  await assertFails(updateDoc(d(me, 'numbers/comp1~cc-a~7'), { holder: 'driver1#kid:x' }), 'holders only touch lastAt and name');
  await assertFails(updateDoc(d(them, 'numbers/comp1~cc-a~7'), { lastAt: 1 }), 'not the holder');
  await assertFails(deleteDoc(d(them, 'numbers/comp1~cc-a~7')));
  await assertSucceeds(setDoc(d(org, 'numbers/comp1~cc-a~20'), rec({ num: '20', uid: 'driver2', holder: 'driver2#self' })), 'organizers seed claims');
  await assertSucceeds(deleteDoc(d(org, 'numbers/comp1~cc-a~7')), 'organizers release');
  await assertSucceeds(deleteDoc(d(me, 'numbers/comp1~cc-a~8')), 'holders give up');
});

test('walk-in runs: the driver asks for themselves, an organizer links the runs in one batch', async () => {
  const me = as(users.driver), them = as(users.driver2), mod = as(users.mod), other = as(users.otherMod), desk = as(users.desk);
  await assertSucceeds(setDoc(d(desk, 'contests/open/entries/walk-ab12cd'), { uid: 'walk-ab12cd', name: 'Pat Driver', email: '', adult: true, young: 1, self: {}, kidCounts: {}, kidConsent: true, kidNames: ['Sam'], kidIds: [''], counts: {}, present: true, free: 0 }), 'the desk adds a walk-in family');
  const run = { uid: 'walk-ab12cd', classId: 'stock', k: 0, kid: null, kidId: '', young: false, display: 'Pat D.', present: true, state: 'waiting' };
  const b = writeBatch(desk); b.update(d(desk, 'contests/open/entries/walk-ab12cd'), { counts: { stock: 1 }, self: { stock: 1 }, kidCounts: {}, carsFor: {} }); b.set(d(desk, 'contests/open/runs/walk-ab12cd_stock_0'), run);
  await assertSucceeds(b.commit());
  const id = 'open~walk-ab12cd~driver1', ask = { cid: 'open', compId: 'comp1', walkId: 'walk-ab12cd', uid: 'driver1', name: 'Pat Driver', email: 'driver@example.com', kids: [{ id: 'k1', nick: 'Sam' }], at: NOW, status: 'asked' };
  await assertFails(setDoc(d(me, 'walklinks/' + id), { ...ask, status: 'linked' }), 'can\'t approve it yourself');
  await assertFails(setDoc(d(me, 'walklinks/' + id), { ...ask, email: 'mod@example.com' }), 'your own email');
  await assertFails(setDoc(d(me, 'walklinks/' + id), { ...ask, compId: 'comp2' }), 'the event\'s own competition');
  await assertFails(setDoc(d(me, 'walklinks/open~walk-zzzzzz~driver1'), { ...ask, walkId: 'walk-zzzzzz' }), 'no such walk-in');
  await assertFails(setDoc(d(them, 'walklinks/' + id), ask), 'not for someone else');
  await assertFails(setDoc(d(as(users.driver, false), 'walklinks/' + id), ask), 'email not confirmed');
  await assertSucceeds(setDoc(d(me, 'walklinks/' + id), ask));
  await assertSucceeds(getDocs(query(collection(me, 'walklinks'), where('uid', '==', 'driver1'))));
  await assertSucceeds(getDocs(query(collection(mod, 'walklinks'), where('compId', '==', 'comp1'))));
  await assertFails(getDoc(d(them, 'walklinks/' + id)), 'nobody else sees it'); await assertFails(getDoc(d(other, 'walklinks/' + id))); await assertFails(getDoc(d(desk, 'walklinks/' + id)));
  await assertFails(updateDoc(d(me, 'walklinks/' + id), { status: 'linked' })); await assertFails(updateDoc(d(desk, 'walklinks/' + id), { status: 'linked' }), 'organizers only');
  await assertFails(updateDoc(d(me, 'contests/open/runs/walk-ab12cd_stock_0'), { uid: 'driver1' }), 'a driver can\'t take the runs');
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'numbers/comp1~stock~31'), { compId: 'comp1', classId: 'stock', num: '31', uid: 'walk-ab12cd', holder: 'walk-ab12cd#self', name: 'Pat D.' }));
  const link = db => { const w = writeBatch(db); w.update(d(db, 'contests/open/runs/walk-ab12cd_stock_0'), { uid: 'driver1', kidId: '' }); w.set(d(db, 'contests/open/results/stock'), { classId: 'stock', name: 'Stock', scale: '', at: NOW, limitMs: 180000, buttons: [], judges: {}, rows: [] });
    w.update(d(db, 'numbers/comp1~stock~31'), { uid: 'driver1', holder: 'driver1#self' }); w.update(d(db, 'walklinks/' + id), { status: 'linked', by: 'mod@example.com', decidedAt: NOW, moved: { runs: {}, prizes: [], numbers: {} } }); return w.commit(); };
  await assertFails(link(other), 'another competition\'s organizer'); await assertSucceeds(link(mod));
  await assertFails(updateDoc(d(mod, 'walklinks/' + id), { uid: 'driver2' }), 'who asked stays');
  await assertFails(deleteDoc(d(me, 'walklinks/' + id)), 'linked ones stay, so they can be undone');
  await assertSucceeds(updateDoc(d(mod, 'walklinks/' + id), { status: 'asked', moved: null })); await assertSucceeds(deleteDoc(d(me, 'walklinks/' + id)));
});

test('truck transfers: the owner offers, only the named person accepts, the truck keeps its id', async () => {
  const me = as(users.driver), them = as(users.driver2), other = as(users.desk);
  const offer = { fromUid: 'driver1', fromName: 'Pat D.', toEmail: 'driver2@example.com', carId: 't1', car: { name: 'Blue truck' }, pedigree: [], status: 'offered', at: NOW };
  await assertFails(setDoc(d(me, 'transfers/x0'), { ...offer, carId: 'nope' }), 'must own the truck');
  await assertFails(setDoc(d(me, 'transfers/x0'), { ...offer, toEmail: 'driver@example.com' }), 'not to yourself');
  await assertFails(setDoc(d(them, 'transfers/x0'), offer), 'only the owner offers');
  await assertSucceeds(setDoc(d(me, 'transfers/x1'), offer));
  await assertSucceeds(getDoc(d(them, 'transfers/x1')));
  await assertFails(getDoc(d(other, 'transfers/x1')), 'nobody else sees it');
  await assertFails(updateDoc(d(other, 'transfers/x1'), { status: 'accepted' }));
  await assertFails(updateDoc(d(them, 'transfers/x1'), { status: 'accepted', toEmail: 'x@example.com' }), 'status only');
  await assertSucceeds(setDoc(d(them, 'profiles/driver2/cars/t1'), { name: 'Blue truck', number: '12', ts: NOW, from: 'Pat D.', pedigree: [{ kind: 'result', event: 'MRR', place: 1 }] }), 'same car id in the new garage');
  await assertSucceeds(updateDoc(d(them, 'transfers/x1'), { status: 'accepted', acceptedAt: NOW }));
  await assertFails(updateDoc(d(them, 'transfers/x1'), { status: 'declined' }), 'already decided');
  await assertSucceeds(updateDoc(d(me, 'transfers/x1'), { status: 'done' }));
  await assertSucceeds(setDoc(d(me, 'transfers/x2'), offer));
  await assertSucceeds(updateDoc(d(me, 'transfers/x2'), { status: 'cancelled' }));
  await assertFails(updateDoc(d(them, 'transfers/x2'), { status: 'accepted' }), 'cancelled offers can\'t be accepted');
});

test('season prizes: organizers plan and hand them over, holds live on the season, others only look', async () => {
  const mod = as(users.mod), other = as(users.otherMod), help = as(users.helper), drv = as(users.driver);
  await assertSucceeds(setDoc(d(mod, 'seasons/sp1'), { compId: 'comp1', name: 'Winter', start: '2026-12-01', end: '2027-03-31', prizes: true }));
  const p = { compId: 'comp1', seasonId: 'sp1', scope: 'season', cls: 'Stock', place: 1, title: 'Champion trophy', kind: 'trophy', value: 50, sponsor: '', given: null, ts: NOW };
  await assertSucceeds(setDoc(d(mod, 'seasonPrizes/a'), p));
  await assertFails(setDoc(d(mod, 'seasonPrizes/b'), { ...p, place: 4 }), 'places 1 to 3');
  await assertFails(setDoc(d(other, 'seasonPrizes/c'), p), 'another competition\'s organizer');
  await assertFails(setDoc(d(other, 'seasonPrizes/c'), { ...p, compId: 'comp2' }), 'season belongs to comp1');
  await assertFails(setDoc(d(help, 'seasonPrizes/c'), p), 'moderators don\'t plan season prizes');
  await assertSucceeds(updateDoc(d(mod, 'seasonPrizes/a'), { given: { driver: 'p#self', name: 'Pat', at: NOW } }));
  await assertFails(updateDoc(d(drv, 'seasonPrizes/a'), { given: null }));
  await assertSucceeds(getDoc(d(anon(), 'seasonPrizes/a')));
  await assertSucceeds(updateDoc(d(mod, 'seasons/sp1'), { prizeHold: { 'season|Stock|1': true } }));
  await assertFails(updateDoc(d(mod, 'seasons/sp1'), { prizeHold: 'x' }), 'prizeHold must be a map');
  await assertFails(deleteDoc(d(drv, 'seasonPrizes/a')));
  await assertSucceeds(deleteDoc(d(mod, 'seasonPrizes/a')));
});

test('rulesets: a competition\'s own stay private to its organizers; admins publish the standard ones', async () => {
  const mod = as(users.mod), other = as(users.otherMod), help = as(users.helper), drv = as(users.driver), adm = as(users.admin);
  const r = { compId: 'comp1', name: 'Winter rules', scoreButtons: [{ id: 'a', label: 'Gate', pts: 10 }], rev: 1 };
  await assertSucceeds(setDoc(d(mod, 'rulesets/r1'), r));
  await assertSucceeds(setDoc(d(adm, 'rulesets/loose'), { ...r, compId: '' }));
  await assertFails(setDoc(d(other, 'rulesets/r2'), r), 'not their competition');
  await assertFails(setDoc(d(help, 'rulesets/r2'), r), 'moderators don\'t manage rulesets');
  const mine = (db, id) => getDocs(query(collection(db, 'rulesets'), where('compId', '==', id)));
  await assertSucceeds(mine(mod, 'comp1'));
  await assertFails(mine(other, 'comp1')); await assertFails(mine(drv, 'comp1')); await assertFails(mine(mod, ''));
  await assertSucceeds(mine(adm, ''));
  await assertFails(getDocs(collection(mod, 'rulesets')), 'no listing everyone\'s');
  await assertFails(getDoc(d(other, 'rulesets/r1')));
  await assertSucceeds(updateDoc(d(mod, 'rulesets/r1'), { rev: 2 }));
  await assertFails(updateDoc(d(mod, 'rulesets/r1'), { compId: 'comp2' }), 'can\'t hand it to another competition');
  await assertFails(updateDoc(d(other, 'rulesets/r1'), { rev: 3 })); await assertFails(deleteDoc(d(other, 'rulesets/r1')));
  await assertSucceeds(updateDoc(d(mod, 'competitions/comp1'), { defaultRuleset: 's:r1' }));
  await assertSucceeds(deleteDoc(d(mod, 'rulesets/r1')));

  await assertSucceeds(setDoc(d(adm, 'standards/sorrca-2024'), { name: 'SORRCA', rev: 2 }));
  await assertSucceeds(getDocs(collection(mod, 'standards'))); await assertFails(getDocs(collection(anon(), 'standards')));
  await assertFails(setDoc(d(mod, 'standards/sorrca-2024'), { rev: 3 }));
  await assertSucceeds(setDoc(d(adm, 'rulesetDrafts/sorrca-2024'), { name: 'SORRCA' }));
  await assertFails(getDoc(d(mod, 'rulesetDrafts/sorrca-2024')), 'drafts are admin-only');
});

test('the nightly backup query returns every collection, nested ones too, page by page', async () => {
  const { allDocs } = await import('../../src/gfs.js'); const real = globalThis.fetch, asked = [];
  await env.withSecurityRulesDisabled(async c => { const b = writeBatch(c.firestore()); for (let i = 0; i < 480; i++) b.set(doc(c.firestore(), `contests/open/runs/bk${i}`), { n: i }); b.set(doc(c.firestore(), 'zzz/last'), { ok: true }); await b.commit(); for (let i = 0; i < 40; i++) await setDoc(doc(c.firestore(), `soundsets/s/sounds/x${i}`), { n: i }); });
  // The same request the Worker sends, answered by the emulator (its admin token is 'owner').
  globalThis.fetch = (u, o = {}) => { u = String(u); if (u.includes('oauth2')) return Promise.resolve(new Response(JSON.stringify({ access_token: 'owner', expires_in: 3600 }))); asked.push(u); return real(u.replace('https://firestore.googleapis.com', `http://${host}:${port}`), o); };
  try {
    const { privateKey } = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    const pem = '-----BEGIN PRIVATE KEY-----\n' + Buffer.from(await crypto.subtle.exportKey('pkcs8', privateKey)).toString('base64') + '\n-----END PRIVATE KEY-----';
    const docs = await allDocs({ FIREBASE_PROJECT_ID: env.projectId, GOOGLE_SA_KEY: JSON.stringify({ client_email: 'a@b', private_key: pem }) }, { left: 40 }, p => !p.startsWith('admins/'));
    const paths = docs.map(x => x.path), has = p => assert.ok(paths.includes(p), p);
    ['zzz/last', 'contests/open', 'competitions/comp1', 'contests/open/runs/bk479', 'soundsets/s/sounds/x39'].forEach(has);
    assert.ok(paths.some(p => p.startsWith('members/'))); assert.ok(!paths.some(p => p.startsWith('admins/')));
    assert.equal(new Set(paths).size, paths.length, 'nothing twice'); assert.ok(asked.length >= 2, 'more than one page');
  } finally { globalThis.fetch = real; }
});

test('multi-date requests: a driver asks for a date before it opens; only then, and only their own', async () => {
  const me = as(users.driver), uid = users.driver.uid, req = (u, extra = {}) => ({ uid: u.uid, email: u.email, name: 'Pat Driver', ts: NOW, fromCid: 'open', entry: { ...entry(u), uid: u.uid }, ...extra });
  await assertSucceeds(setDoc(d(me, `contests/later/requests/${uid}`), req(users.driver)));
  await assertSucceeds(getDoc(d(me, `contests/later/requests/${uid}`)));
  await assertFails(getDoc(d(as(users.driver2), `contests/later/requests/${uid}`)), 'not someone else\'s');
  await assertSucceeds(getDoc(d(as(users.mod), `contests/later/requests/${uid}`)), 'organizers see requests');
  await assertFails(getDoc(d(as(users.desk), `contests/later/requests/${uid}`)), 'requests carry an email');
  await assertFails(setDoc(d(as(users.driver2), `contests/later/requests/${uid}`), req(users.driver2)), 'only under your own id');
  await assertFails(setDoc(d(me, `contests/open/requests/${uid}`), req(users.driver)), 'an open date gets an entry, not a request');
  await assertFails(setDoc(d(me, `contests/auto/requests/${uid}`), req(users.driver)), 'not for an unpublished event');
  await assertFails(setDoc(d(me, `contests/later/requests/${uid}`), req(users.driver, { entry: { ...entry(users.driver), uid, present: true } })), 'not checked in');
  await assertFails(setDoc(d(me, `contests/later/requests/${uid}`), req(users.driver, { entry: { ...entry(users.driver), uid, payments: [{ amt: 10 }] } })), 'no payments');
  await assertFails(setDoc(d(me, `contests/later/requests/${uid}`), req(users.driver, { extra: 1 })), 'no other fields');
  await assertFails(setDoc(d(as(users.driver, false), `contests/later/requests/${uid}`), req(users.driver)), 'verified email');
  await assertSucceeds(deleteDoc(d(me, `contests/later/requests/${uid}`)));
});

test('whole-series sign-ups: the driver makes and drops their own; organizers can read them', async () => {
  const me = as(users.driver), uid = users.driver.uid, id = `comp1~cup~${uid}`, sub = { uid, email: users.driver.email, name: 'Pat', compId: 'comp1', seriesId: 'cup', seasonId: 's1', fromCid: 'open', ts: NOW };
  await assertSucceeds(setDoc(d(me, 'seriesSubs/' + id), sub));
  await assertFails(setDoc(d(me, `seriesSubs/comp1~other~${uid}`), sub), 'the id names the series');
  await assertFails(setDoc(d(as(users.driver2), 'seriesSubs/' + id), sub), 'not for someone else');
  await assertFails(setDoc(d(me, 'seriesSubs/' + id), { ...sub, email: 'x@example.com' }), 'their own email');
  await assertSucceeds(getDoc(d(as(users.mod), 'seriesSubs/' + id)));
  await assertFails(getDoc(d(as(users.driver2), 'seriesSubs/' + id)));
  await assertSucceeds(deleteDoc(d(me, 'seriesSubs/' + id)));
});

test('returning drivers register early; everyone else waits for the opening', async () => {
  await assertSucceeds(setDoc(d(as(users.driver), `contests/earlyev/entries/${users.driver.uid}`), entry(users.driver)), 'on the returning list');
  await assertFails(setDoc(d(as(users.driver2), `contests/earlyev/entries/${users.driver2.uid}`), entry(users.driver2)), 'not on it');
  await assertFails(setDoc(d(as(users.driver), `contests/later/entries/${users.driver.uid}`), entry(users.driver)), 'no early window on that event');
});

test('returning list: organizers manage it; drivers can only look up themselves', async () => {
  const mod = as(users.mod), rec = { compId: 'comp1', email: 'old@example.com', name: 'Old Timer', source: 'organizer', at: NOW };
  await assertSucceeds(setDoc(d(mod, 'returning/comp1~old@example.com'), rec));
  await assertFails(setDoc(d(mod, 'returning/comp1~x@example.com'), rec), 'the id is the competition and email');
  await assertFails(setDoc(d(as(users.otherMod), 'returning/comp1~old2@example.com'), { ...rec, email: 'old2@example.com' }), 'another competition\'s organizer');
  await assertFails(setDoc(d(as(users.driver2), 'returning/comp1~driver2@example.com'), { ...rec, email: 'driver2@example.com' }), 'drivers can\'t add themselves');
  await assertSucceeds(getDoc(d(as(users.driver), 'returning/comp1~driver@example.com')), 'your own');
  await assertSucceeds(getDoc(d(as(users.driver2), 'returning/comp1~driver2@example.com')), 'your own, even when you aren\'t on it');
  await assertFails(getDoc(d(as(users.driver2), 'returning/comp1~driver@example.com')), 'not someone else\'s');
  await assertSucceeds(deleteDoc(d(mod, 'returning/comp1~old@example.com')));
});

test('emails: the person, organizers and moderators with contact details only; judges, other drivers and visitors never', async () => {
  const p = 'contests/open/contacts/driver1', mail = users.driver.email;
  await env.withSecurityRulesDisabled(async ctx => {
    const put = (path, v) => setDoc(doc(ctx.firestore(), path), v);
    await put(p, { email: mail, at: NOW });
    await put('members/helper@example.com__comp1', { email: 'helper@example.com', compId: 'comp1', role: 'moderator', perms: ['contacts'], events: [], until: 0 });
  });
  for (const u of [users.driver, users.mod, users.admin, users.helper]) await assertSucceeds(getDoc(d(as(u), p)));
  for (const u of [users.mod, users.admin, users.helper]) await assertSucceeds(getDocs(collection(as(u), 'contests/open/contacts')));
  for (const db of [users.desk, users.marshal, users.head, users.judge, users.driver2, users.otherMod, users.expired, users.scoped].map(u => as(u)).concat(anon())) {
    await assertFails(getDoc(d(db, p))); await assertFails(getDocs(collection(db, 'contests/open/contacts')));
  }
  for (const u of [users.desk, users.helper, users.driver2]) await assertFails(setDoc(d(as(u), p), { email: u.email, at: NOW }));
  await assertFails(deleteDoc(d(as(users.helper), p)));
  await assertFails(setDoc(d(as(users.driver), p), { email: 'other@example.com', at: NOW }));
  await assertFails(setDoc(d(as(users.driver, false), p), { email: mail, at: NOW }));
  await assertFails(setDoc(d(as(users.driver), p), { email: mail, at: NOW, x: 1 }));
  await assertFails(setDoc(d(as(users.driver), p), { email: mail, at: NOW, answers: Object.fromEntries(Array.from({ length: 41 }, (_, i) => ['q' + i, 'x'])) }));
  await assertSucceeds(deleteDoc(d(as(users.mod), p))); await assertSucceeds(setDoc(d(as(users.mod), p), { email: mail, at: NOW }), 'undo of a deleted registration');
});

test('emails: a registration is saved without one, together with the contact record; an old app can still send it along', async () => {
  const me = as(users.driver2), p = 'contests/open/entries/driver2', { email, ...noMail } = entry(users.driver2), both = db => { const b = writeBatch(db); b.set(d(db, p), noMail); b.set(d(db, 'contests/open/contacts/driver2'), { email, at: NOW, answers: { heard: 'YouTube' } }, { mergeFields: ['email', 'at', 'answers'] }); return b.commit(); };
  await assertFails(both(as(users.driver)));
  await assertSucceeds(both(me)); await assertSucceeds(both(me));
  await assertSucceeds(setDoc(d(me, p), entry(users.driver2)), 'old app');
  await assertFails(setDoc(d(me, p), entry(users.driver2, { email: 'someone@else.com' })));
});

test('emails: withdrawing after registration closed works whether or not the registration still has its email', async () => {
  const p = 'contests/closed/entries/driver2', out = { counts: {}, withdrawn: true, ts: NOW + 1 }, { email, ...noMail } = entry(users.driver2);
  const seedAs = v => env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), p), v)), me = as(users.driver2);
  await seedAs(entry(users.driver2)); await assertSucceeds(setDoc(d(me, p), { ...noMail, ...out }));
  await seedAs(noMail); await assertSucceeds(setDoc(d(me, p), { ...noMail, ...out }));
  await seedAs(noMail); await assertFails(setDoc(d(me, p), { ...noMail, ...out, email: 'x@example.com' }));
});

test('same-person links: the event\'s team reads them, only the server writes them; anyone can ask for the rules version', async () => {
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'contests/open/links/same'), { same: { a: 'b' } }));
  await assertSucceeds(getDoc(d(as(users.desk), 'contests/open/links/same')));
  for (const db of [as(users.judge), as(users.driver), anon()]) await assertFails(getDoc(d(db, 'contests/open/links/same')));
  for (const u of [users.desk, users.mod, users.driver]) await assertFails(setDoc(d(as(u), 'contests/open/links/same'), { same: {} }));
  await assertSucceeds(getDoc(d(anon(), 'rulesVersion/contacts'))); await assertFails(setDoc(d(as(users.admin), 'rulesVersion/contacts'), { a: 1 }));
});

test('registrations: only counts the app could make, under their own id, without the server\'s own note', async () => {
  const me = as(users.driver2), p = 'contests/open/entries/driver2', put = o => setDoc(d(me, p), entry(users.driver2, o));
  await assertSucceeds(put({ counts: { k1: 2 }, self: { k1: 2 }, gain: { k1: 2 }, wait: { k2: { n: 1, ts: NOW } } }));
  for (const counts of [{ k1: 100000 }, { k1: -9 }, { k1: '2' }, { k1: 1.5 }, { k1: 1, k2: { a: 1 } }]) await assertFails(put({ counts }));
  await assertFails(put({ self: { k1: 5000 } })); await assertFails(put({ gain: { k1: -1 } })); await assertFails(put({ wait: 'x' }));
  await assertFails(put({ uid: 'driver1' })); await assertFails(put({ fromRequest: 1 }));
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), p), entry(users.driver2, { fromRequest: 5 })));
  await assertSucceeds(put({ fromRequest: 5 })); await assertSucceeds(put({})); await assertFails(put({ fromRequest: 5 }));
});

test('scores from a judge hold numbers; pictures hold only a picture', async () => {
  const j = as(users.judge), run = { runId: 'r1', status: 'live' };
  await assertSucceeds(setDoc(d(j, 'contests/open/scores/r1'), { ...run, total: 3, base: 3, penalty: 0, timeMs: null, counts: { a: 1 } }));
  for (const x of [{ total: '<b>3</b>' }, { base: 'x' }, { timeMs: 'x' }, { counts: 'x' }]) await assertFails(setDoc(d(j, 'contests/open/scores/r1'), { ...run, total: 3, ...x }));
  const card = photo => setDoc(d(as(users.driver), 'truckCards/abcdefghij0123456789'), { uid: users.driver.uid, by: 'Pat', name: 'Rig', photo });
  await assertSucceeds(card('data:image/jpeg;base64,AAAA+/9=')); await assertSucceeds(card(''));
  for (const bad of ['data:image/png;base64,AA" onerror="x', 'https://example.com/a.png', 'data:image/svg+xml;base64,AAAA']) await assertFails(card(bad));
});

// ---------- practice events ----------
const CODE = 'abcdefgh12345678';
async function seedPractice(extra = {}) {
  await env.withSecurityRulesDisabled(async ctx => { const db = ctx.firestore();
    const live = (await getDoc(doc(db, 'contests/open'))).data();
    await setDoc(doc(db, 'contests/prac'), { ...live, published: false, regMode: 'open', regOpen: true, regUntil: 0, practice: { of: 'open', end: NOW + 3600e3, del: NOW + 7200e3 }, ...extra });
    await setDoc(doc(db, 'contests/prac/private/invite'), { code: CODE, at: NOW });
  });
}
const joinIt = (u, code = CODE, verified = true) => setDoc(d(as(u, verified), `contests/prac/invited/${u.uid}`), { code, at: NOW });
const signUp = u => setDoc(d(as(u), `contests/prac/entries/${u.uid}`), entry(u));
test('practice: only someone who opened the invite link can register', async () => {
  await seedPractice();
  await assertFails(signUp(users.driver));
  await assertFails(joinIt(users.driver, 'wrongwrongwrong1'));
  await assertFails(joinIt(users.driver, CODE, false));
  await assertFails(setDoc(d(as(users.driver), `contests/prac/invited/${users.driver2.uid}`), { code: CODE, at: NOW }));
  await assertFails(getDoc(d(as(users.driver), 'contests/prac/private/invite')));
  await assertSucceeds(joinIt(users.driver));
  await assertSucceeds(signUp(users.driver));
  await assertSucceeds(getDoc(d(as(users.driver), `contests/prac/invited/${users.driver.uid}`)));
  await assertFails(signUp(users.driver2));
});
test('practice: a replaced link stops working, and people who joined stay in', async () => {
  await seedPractice(); await assertSucceeds(joinIt(users.driver));
  await assertSucceeds(setDoc(d(as(users.admin), 'contests/prac/private/invite'), { code: 'newcode-newcode-1', at: NOW }));
  await assertFails(joinIt(users.driver2)); await assertSucceeds(signUp(users.driver));
});
test('practice: nobody joins or registers once it has closed', async () => {
  await seedPractice(); await assertSucceeds(joinIt(users.driver));
  await seedPractice({ practice: { of: 'open', end: NOW - 1000, del: NOW + 1e9 } });
  await assertFails(joinIt(users.driver2)); await assertFails(signUp(users.driver));
});
test('practice: a real event has no invite link, and only admins make or unmake a practice event', async () => {
  await seedPractice();
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'contests/open/private/invite'), { code: CODE, at: NOW }));
  await assertFails(setDoc(d(as(users.driver), `contests/open/invited/${users.driver.uid}`), { code: CODE, at: NOW }));
  const practice = { of: 'open', end: NOW + 1e6, del: NOW + 2e6 };
  await assertFails(setDoc(d(as(users.mod), 'contests/new1'), { compId: 'comp1', name: 'x', practice }));
  await assertSucceeds(setDoc(d(as(users.mod), 'contests/new1'), { compId: 'comp1', name: 'x' }));
  await assertFails(updateDoc(d(as(users.mod), 'contests/new1'), { practice }));
  await assertFails(updateDoc(d(as(users.mod), 'contests/prac'), { practice: null }));
  await assertSucceeds(updateDoc(d(as(users.mod), 'contests/prac'), { location: 'Shop' }));
  await assertSucceeds(updateDoc(d(as(users.admin), 'contests/new1'), { practice }));
});
test('practice: registering for a real event still needs no invitation', async () => {
  await assertSucceeds(setDoc(d(as(users.driver2), `contests/open/entries/${users.driver2.uid}`), entry(users.driver2)));
});

test('contest start: organizers any time; moderators with calls or run order in competition hours; nobody else', async () => {
  const start = u => setDoc(d(as(u), 'contests/open/live/start'), { at: NOW, by: u.uid, name: 'x' });
  await assertSucceeds(start(users.mod)); await assertSucceeds(start(users.admin));
  await assertSucceeds(start(users.marshal));
  for (const u of [users.desk, users.judge, users.driver, users.otherMod, users.expired]) await assertFails(start(u));
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), 'contests/open'), { liveWins: [{ f: NOW - 9e6, u: NOW - 8e6 }] }));
  await assertFails(start(users.marshal), 'after hours'); await assertSucceeds(start(users.mod));
  await assertSucceeds(getDoc(d(anon(), 'contests/open/live/start')));
});
test('on my way: a driver answers their own call, and only judges and the team see the others', async () => {
  const run = (id, o) => env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'contests/open/runs/' + id), { uid: users.driver.uid, classId: 'k', state: 'called', calledAt: 500, ...o }));
  await run('rA', {}); await run('rB', { uid: users.driver2.uid }); await run('rC', { state: 'waiting' });
  const say = (u, id, o = {}) => setDoc(d(as(u), 'contests/open/replies/' + id), { uid: u.uid, a: 'way', at: NOW, calledAt: 500, ...o });
  await assertSucceeds(getDoc(d(as(users.driver), 'contests/open/replies/rA')), 'before there is an answer');
  await assertSucceeds(say(users.driver, 'rA')); await assertSucceeds(say(users.driver, 'rA', { a: 'time' }));
  await assertFails(say(users.driver, 'rB'), 'someone else\u2019s run'); await assertFails(say(users.driver, 'rC'), 'not called');
  await assertFails(say(users.driver, 'rA', { calledAt: 400 }), 'an earlier call'); await assertFails(say(users.driver, 'rA', { a: 'hi' })); await assertFails(say(users.driver, 'rA', { note: 'x' }));
  await assertSucceeds(getDoc(d(as(users.driver), 'contests/open/replies/rA'))); await assertFails(getDoc(d(as(users.driver2), 'contests/open/replies/rA')));
  await assertSucceeds(getDocs(collection(as(users.marshal), 'contests/open/replies'))); await assertFails(getDocs(collection(as(users.driver), 'contests/open/replies')));
});
test('no-shows: a judge can swap runs, send one to the end and call the next', async () => {
  await env.withSecurityRulesDisabled(async ctx => { for (const [id, uid, state] of [['nA', 'driver1', 'called'], ['nB', 'driver2', 'waiting']]) await setDoc(doc(ctx.firestore(), 'contests/open/runs/' + id), { uid, classId: 'k', state, seq: 1, present: true, paid: true, tech: true }); });
  const db = as(users.judge), b = writeBatch(db);
  b.update(doc(db, 'contests/open/runs/nA'), { state: 'waiting', seq: 9, pinOrder: false, skips: 1, missed: 1, missedAt: NOW, missOpen: true }); b.update(doc(db, 'contests/open/runs/nB'), { state: 'called', calledAt: NOW, missOpen: false });
  await assertSucceeds(b.commit());
});
