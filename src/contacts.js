// Moves drivers' emails out of registrations, judge records and phone alert records into contests/{cid}/contacts/{uid},
// which only the driver, the organizers and moderators with "Driver contact details" can read (see public/lib/contacts.js).
//  - emailsTick (the every-10-minutes cron) does each event once and marks it emailsAt. An admin can undo it with
//    config/emails {off: true}, which copies the emails back; nothing is ever deleted from contacts.
//  - After that, an older copy of the app may still save an email in a record: syncContest moves it right after a
//    registration, and sweep (nightly, and when a judge unlocks) catches the rest.
import {getDoc, listDocs, commit, patchDoc, queryEq, base} from './gfs.js';
import {sameMap, withEmails} from '../public/lib/contacts.js';
import {eventStart} from '../public/lib/regwindow.js';
const CHUNK = 200;   // two writes per person, and Firestore takes 500 at a time
export const SWEEP_COST = 9;   // outside requests one event may take

// The driver's email, for sending to one person.
export const emailOf = async (env, cid, e) => e.email || (await getDoc(env, `contests/${cid}/contacts/${e.id}`))?.email || '';
// An event's registrations with their emails (two reads).
export async function listEntries(env, cid) {
  const [entries, contacts] = await Promise.all([listDocs(env, `contests/${cid}/entries`), listDocs(env, `contests/${cid}/contacts`)]);
  return withEmails(entries, contacts);
}

// have = accounts that already have a contact record (their record wins over an older judge or alert record).
// Each record only changes if nobody saved it since it was read; otherwise the next run gets it.
export async function moveEmails(env, cid, col, list, have = new Set()) {
  const todo = list.filter(d => d.email); let n = 0;
  for (let i = 0; i < todo.length; i += CHUNK) {
    const part = todo.slice(i, i + CHUNK);
    await commit(env, part.flatMap(d => [...(have.has(d.id) ? [] : [{set: `contests/${cid}/contacts/${d.id}`, data: {email: d.email, at: Date.now()}}]), {patch: `contests/${cid}/${col}/${d.id}`, remove: ['email'], updateTime: d._updateTime}]));
    part.forEach(d => have.add(d.id)); n += part.length;
  }
  return n;
}

export async function sweep(env, c) {
  const p = `contests/${c.id}`, [entries, judges, contacts, push, links] = await Promise.all([...['entries', 'judges', 'contacts', 'push'].map(x => listDocs(env, `${p}/${x}`)), getDoc(env, `${p}/links/same`)]);
  const same = sameMap(entries, judges, contacts), flat = o => JSON.stringify(Object.entries(o || {}).sort());
  if (flat(same) !== flat(links?.same)) await patchDoc(env, `${p}/links/same`, {same, at: Date.now()});   // before the emails go, so nobody is unmatched in between
  let n = await moveEmails(env, c.id, 'entries', entries);
  const have = new Set([...contacts.map(x => x.id), ...entries.filter(e => e.email).map(e => e.id)]);
  n += await moveEmails(env, c.id, 'judges', judges, have);
  // Phone alert records: the team's own emails stay, because sponsor updates find organizers' phones by them.
  const mailed = push.filter(x => x.email);
  if (mailed.length) {
    const team = new Set(c.compId ? (await queryEq(env, 'members', 'compId', c.compId)).map(m => String(m.email).toLowerCase()) : []);
    n += await moveEmails(env, c.id, 'push', mailed.filter(x => !team.has(String(x.email).toLowerCase())), have);
  }
  return n;
}

async function putBack(env, c) {
  const p = `contests/${c.id}`, [entries, judges, contacts] = await Promise.all(['entries', 'judges', 'contacts'].map(x => listDocs(env, `${p}/${x}`)));
  const by = new Map(contacts.map(x => [x.id, x.email])), ops = [['entries', entries], ['judges', judges]].flatMap(([col, l]) => l.filter(d => !d.email && by.get(d.id)).map(d => ({patch: `${p}/${col}/${d.id}`, data: {email: by.get(d.id)}, updateTime: d._updateTime})));
  for (let i = 0; i < ops.length; i += CHUNK * 2) await commit(env, ops.slice(i, i + CHUNK * 2));
}

// The app goes live a few minutes before the database rules do, and until then organizers couldn't read contact records.
// The new rules let anyone ask for rulesVersion/contacts (which doesn't exist: 404); the old ones refuse (403).
const rulesLive = async env => (await fetch(`${base(env)}/rulesVersion/contacts`)).status === 404;

export async function emailsTick(env, now, budget, cs) {
  const out = {moved: [], back: []}, use = n => { budget.left -= n; return budget.left >= 0; };
  if (budget.left < SWEEP_COST + 2 || !use(1)) return out;
  const off = !!(await getDoc(env, 'config/emails'))?.off, todo = cs.filter(c => off ? c.emailsAt : !c.emailsAt).sort((a, b) => (eventStart(b) || '').localeCompare(eventStart(a) || ''));
  if (!todo.length || (!off && (!use(1) || !await rulesLive(env)))) return out;
  for (const c of todo) {
    if (budget.left < SWEEP_COST) break; use(SWEEP_COST);
    try {
      if (off) { await patchDoc(env, `contests/${c.id}`, {}, {remove: ['emailsAt']}); try { await putBack(env, c); } catch (e) { await patchDoc(env, `contests/${c.id}`, {emailsAt: now}); throw e; } out.back.push(c.id); }
      else { await sweep(env, c); await patchDoc(env, `contests/${c.id}`, {emailsAt: now}); c.emailsAt = now; out.moved.push(c.id); }
    } catch (e) { console.warn('emails', c.id, e.message); }   // someone saved meanwhile: the next run does it
  }
  return out;
}
