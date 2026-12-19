// Firestore security rules tests. Runs against the Firestore emulator:
//   npm ci --prefix test/rules
//   npx --prefix test/rules firebase emulators:exec --only firestore --project demo-switchback "node --test test/rules/"
// (or `npm test` inside test/rules). Needs Java for the emulator.
//
// Tests marked { todo: 'FINDING ...' } describe the safer behavior we would want but the current rules do not enforce.
// They are reported but do not fail the run; flip them to normal tests once the rule is tightened.
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs } from 'firebase/firestore';

const here = dirname(fileURLToPath(import.meta.url));
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
let env;

const NOW = Date.now();
const PIN = '4821';
const users = {
  admin: { uid: 'admin1', email: 'admin@example.com' },
  mod: { uid: 'mod1', email: 'mod@example.com' },
  otherMod: { uid: 'mod2', email: 'othermod@example.com' },
  judge: { uid: 'judge1', email: 'judge@example.com' },
  judge2: { uid: 'judge2', email: 'judge2@example.com' },
  driver: { uid: 'driver1', email: 'driver@example.com' },
  driver2: { uid: 'driver2', email: 'driver2@example.com' },
  sponsor: { uid: 'sponsor1', email: 'sponsor@example.com' },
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
    await put('competitions/comp1', { name: 'Mini Rock Rumble', status: 'active', modEmails: ['mod@example.com'] });
    await put('competitions/comp2', { name: 'Other Series', status: 'active', modEmails: ['othermod@example.com'] });
    await put('contests/open', { compId: 'comp1', name: 'Open event', regMode: 'open', published: true });
    await put('contests/closed', { compId: 'comp1', name: 'Closed event', regMode: 'closed' });
    await put('contests/legacy', { compId: 'comp1', regOpen: true });
    await put('contests/past', { compId: 'comp1', regMode: 'open', regUntil: NOW - 60e3 });
    await put('contests/auto', { compId: 'comp1', regMode: 'auto', published: false, regFrom: NOW - 60e3 });
    await put('contests/other', { compId: 'comp2', regMode: 'open', published: true });
    for (const cid of ['open', 'closed']) {
      await put(`contests/${cid}/private/judging`, { pin: PIN });
      await put(`contests/${cid}/judges/judge1`, { pin: PIN, name: 'Jamie Judge' });
      await put(`contests/${cid}/judges/judge2`, { pin: PIN, name: 'Jo Judge' });
      await put(`contests/${cid}/entries/driver1`, parentEntry(users.driver));
      await put(`contests/${cid}/runs/r1`, { uid: 'driver1', classId: 'c18', present: false, tech: false, paid: false, state: 'waiting' });
      await put(`contests/${cid}/scores/live1`, { runId: 'r1', status: 'live', total: 3 });
      await put(`contests/${cid}/scores/final1`, { runId: 'r1', status: 'final', total: 3 });
      await put(`contests/${cid}/cards/r1_judge1`, { uid: 'judge1', runId: 'r1', counts: {} });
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

// ---------------------------------------------------------------- moderators
test('moderators: edit their own competition but not its status, and not another competition', async () => {
  const mod = as(users.mod);
  await assertSucceeds(updateDoc(d(mod, 'competitions/comp1'), { name: 'MRR 2027' }));
  await assertFails(updateDoc(d(mod, 'competitions/comp1'), { status: 'approved-by-me' }));
  await assertFails(updateDoc(d(mod, 'competitions/comp1'), { modEmails: [] }));
  await assertFails(updateDoc(d(mod, 'competitions/comp2'), { name: 'hijack' }));
  await assertFails(setDoc(d(mod, 'competitions/comp3'), { name: 'new', modEmails: ['mod@example.com'] }));
  await assertFails(deleteDoc(d(mod, 'competitions/comp1')));
});

test('moderators: need a verified email to count as a moderator', async () => {
  await assertFails(updateDoc(d(as(users.mod, false), 'competitions/comp1'), { name: 'x' }));
  await assertFails(getDoc(d(as(users.mod, false), 'contests/open/entries/driver1')));
});

test('moderators: create, edit and delete events only in their own competition', async () => {
  const mod = as(users.mod);
  await assertSucceeds(setDoc(d(mod, 'contests/new1'), { compId: 'comp1', name: 'New' }));
  await assertFails(setDoc(d(mod, 'contests/new2'), { compId: 'comp2', name: 'New' }));
  await assertFails(updateDoc(d(mod, 'contests/open'), { compId: 'comp2' }));
  await assertFails(updateDoc(d(mod, 'contests/other'), { name: 'x' }));
  await assertSucceeds(updateDoc(d(as(users.admin), 'contests/open'), { compId: 'comp2' }));
  await assertSucceeds(deleteDoc(d(mod, 'contests/closed')));
  await assertFails(deleteDoc(d(mod, 'contests/other')));
});

test('moderators: are staff only for their own competition\'s events', async () => {
  const other = as(users.otherMod);
  await assertFails(getDoc(d(other, 'contests/open/entries/driver1')));
  await assertFails(getDoc(d(other, 'contests/open/private/judging')));
  await assertFails(setDoc(d(other, 'contests/open/runs/r9'), { uid: 'x' }));
  await assertSucceeds(getDoc(d(as(users.mod), 'contests/open/private/judging')));
});

test('moderators: manage sponsors, inventory and sponsor access for their own competition only', async () => {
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

test('entries: FINDING a driver can write a payment record on their own entry', { todo: 'FINDING: validEntry() does not limit keys, so a driver can add payments/carsFor/anything to their own entry' }, async () => {
  await assertFails(updateDoc(d(as(users.driver), 'contests/open/entries/driver1'),
    { payments: [{ method: 'cash', amount: 50, at: NOW, by: 'driver1' }] }));
});

test('entries (youth/COPPA): FINDING kid names are not limited to a short first name', { todo: 'FINDING: kidNames items are not checked as short strings, so a full name, birthday or anything else fits' }, async () => {
  await assertFails(setDoc(d(as(users.driver2), 'contests/open/entries/driver2'),
    entry(users.driver2, { young: 1, kidNames: ['Samuel Alexander Smith, born 2018-04-02, Lincoln Elementary'] })));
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
  await assertFails(setDoc(d(as(users.judge), 'contests/open/runs/r2'), { uid: 'driver1' }));
  await assertFails(deleteDoc(d(as(users.judge), 'contests/open/runs/r1')));
  await assertSucceeds(getDoc(d(anon(), 'contests/open/runs/r1')));
});

test('runs: FINDING a judge can mark any run paid or teched', { todo: 'FINDING: judges may update every field of a run, including paid, tech, present and uid' }, async () => {
  await assertFails(updateDoc(d(as(users.judge), 'contests/open/runs/r1'), { paid: true }));
});

// ---------------------------------------------------------------- judges
test('judges: joining needs the event PIN', async () => {
  const p = 'contests/open/judges/stranger1';
  await assertFails(setDoc(d(as(users.stranger), p), { pin: '0000', name: 'Guess' }));
  await assertSucceeds(setDoc(d(as(users.stranger), p), { pin: PIN, name: 'Helper' }));
  await assertFails(setDoc(d(as(users.stranger), 'contests/open/judges/driver2'), { pin: PIN }));
  await assertFails(setDoc(d(anon(), 'contests/open/judges/x'), { pin: PIN }));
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

test('judges: a judge of one event has no judge rights at another', async () => {
  await env.withSecurityRulesDisabled(ctx => deleteDoc(doc(ctx.firestore(), 'contests/closed/judges/judge1')));
  await assertFails(setDoc(d(as(users.judge), 'contests/closed/scores/s9'), { status: 'live' }));
  await assertFails(getDoc(d(as(users.judge), 'contests/closed/sigs/r1')));
});

test('scores: judges create and change live scores; only staff change final ones', async () => {
  const j = as(users.judge);
  await assertSucceeds(setDoc(d(j, 'contests/open/scores/s9'), { runId: 'r1', status: 'live' }));
  await assertSucceeds(updateDoc(d(j, 'contests/open/scores/live1'), { total: 5 }));
  await assertFails(updateDoc(d(j, 'contests/open/scores/final1'), { total: -50 }));
  await assertFails(deleteDoc(d(j, 'contests/open/scores/final1')));
  await assertSucceeds(updateDoc(d(as(users.mod), 'contests/open/scores/final1'), { total: 4 }));
  await assertFails(setDoc(d(as(users.driver), 'contests/open/scores/s9'), { status: 'live' }));
  await assertSucceeds(getDoc(d(anon(), 'contests/open/scores/final1')));
});

test('scores: FINDING a judge can create a score that is already final', { todo: 'FINDING: score create by a judge does not require status == "live", so a judge can write a final score staff must then fix' }, async () => {
  await assertFails(setDoc(d(as(users.judge), 'contests/open/scores/s10'), { runId: 'r1', status: 'final', total: -99 }));
});

test('cards: a judge writes only their own scorecard', async () => {
  const j = as(users.judge);
  await assertSucceeds(setDoc(d(j, 'contests/open/cards/r1_judge1'), { uid: 'judge1', runId: 'r1', counts: { touch: 1 } }));
  await assertFails(setDoc(d(j, 'contests/open/cards/r1_judge2'), { uid: 'judge2', runId: 'r1', counts: {} }));
  await assertFails(setDoc(d(j, 'contests/open/cards/r1_judge2'), { uid: 'judge1', runId: 'r1', counts: {} }));
  await assertSucceeds(getDoc(d(as(users.judge2), 'contests/open/cards/r1_judge1')));
  await assertFails(getDoc(d(as(users.driver), 'contests/open/cards/r1_judge1')));
});

test('cards: FINDING a judge can delete the other judge\'s card', { todo: 'FINDING: any judge may delete any card; limit to their own (id ends with _uid) or staff' }, async () => {
  await assertFails(deleteDoc(d(as(users.judge2), 'contests/open/cards/r1_judge1')));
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

test('garage: profile and truck fields are limited', async () => {
  const me = as(users.driver);
  await assertSucceeds(setDoc(d(me, 'profiles/driver1'), { first: 'Pat', last: 'D', carNumber: '7', updatedAt: NOW }));
  await assertFails(setDoc(d(me, 'profiles/driver1'), { first: 'Pat', carNumber: '12345' }));
  await assertFails(setDoc(d(me, 'profiles/driver1'), { first: 'Pat', birthday: '2015-01-01' }));
  const car = { name: 'Red truck', number: '7', scale: '1/18', model: 'TRX-4M', ts: NOW };
  await assertSucceeds(setDoc(d(me, 'profiles/driver1/cars/t2'), car));
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t3'), { ...car, name: 'x'.repeat(41) }));
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t3'), { ...car, number: '12345' }));
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t3'), { ...car, owner: 'driver2' }));
  await assertFails(setDoc(d(me, 'profiles/driver1/cars/t3'), { ...car, photo: 'x'.repeat(300001) }));
});

test('show and shine: a registered driver adds their own truck, not while voting is open', async () => {
  const ss = { uid: 'driver1', display: 'Pat', carName: 'Blue', scale: '1/24', at: NOW };
  await assertSucceeds(setDoc(d(as(users.driver), 'contests/open/ssEntries/driver1'), ss));
  await assertFails(setDoc(d(as(users.driver2), 'contests/open/ssEntries/driver2'), { ...ss, uid: 'driver2' }));
  await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), 'contests/open'), { vote: { state: 'open', round: 1 } }));
  await assertFails(setDoc(d(as(users.driver), 'contests/open/ssEntries/driver1'), { ...ss, carName: 'Changed' }));
  const ballot = { round: 1, device: 'dev1', voter: 'Kid', withUids: [], votes: { '1/24': 'driver1' }, at: NOW };
  await assertSucceeds(setDoc(d(anon(), 'contests/open/ballots/b1'), ballot));
  await assertFails(setDoc(d(anon(), 'contests/open/ballots/b2'), { ...ballot, round: 2 }));
  await assertFails(getDoc(d(anon(), 'contests/open/ballots/b1')));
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
