// Keeps contact details in their own records (see public/lib/contacts.js):
//  - drivers' emails and form answers go from registrations, judge records and phone alert records to
//    contests/{cid}/contacts/{uid}, which only the driver, the organizers and moderators with "Driver contact details" read;
//  - scores, prizes, gift codes, seasons and events say who did something by name.
// tidyTick (the every-10-minutes cron) does each event once and marks it tidyAt, then again daily until it's over, because
// an older copy of the app may still save the old way. syncContest also moves a registration's details right after it's saved.
// An admin can undo it with config/emails {off: true}: contact records are never deleted, and replaced staff emails are kept
// in contests/{cid}/private/staffEmails {list: [{p: record, f: path, v: email, n: name}]}, which only organizers can read.
import {getDoc, listDocs, commit, patchDoc, queryEq, base} from './gfs.js';
import {sameMap, withEmails, hasAnswers, splitAnswers, joinAnswers, emailSpots, putAt, at} from '../public/lib/contacts.js';
import {eventStart, regWindow, eventDays} from '../public/lib/regwindow.js';
const CHUNK = 200;   // two writes per person, and Firestore takes 500 at a time
export const TIDY_COST = 18;   // outside requests one event may take
const DAILY = 20 * 3600e3, AFTER = 3 * 864e5;
const low = e => String(e || '').trim().toLowerCase();

// The driver's email, for sending to one person.
export const emailOf = async (env, cid, e) => e.email || (await getDoc(env, `contests/${cid}/contacts/${e.id}`))?.email || '';
// An event's registrations with their emails (two reads).
export async function listEntries(env, cid) {
  const [entries, contacts] = await Promise.all([listDocs(env, `contests/${cid}/entries`), listDocs(env, `contests/${cid}/contacts`)]);
  return withEmails(entries, contacts);
}

// have = accounts that already have an email in their contact record (it wins over an older judge or alert record).
// Each record only changes if nobody saved it since it was read; otherwise the next run gets it.
export async function moveDetails(env, cid, col, list, have = new Set()) {
  const todo = list.filter(d => d.email || (col === 'entries' && hasAnswers(d)));
  for (let i = 0; i < todo.length; i += CHUNK) {
    const part = todo.slice(i, i + CHUNK);
    await commit(env, part.flatMap(d => {
      const ans = col === 'entries' && hasAnswers(d) ? splitAnswers(d) : null, to = {...(d.email && !have.has(d.id) ? {email: d.email} : {}), ...(ans ? {answers: ans.answers} : {})};
      const from = {patch: `contests/${cid}/${col}/${d.id}`, data: {}, remove: d.email ? ['email'] : [], updateTime: d._updateTime};
      if (ans) { ['answers', 'form'].forEach(k => { if (ans.entry[k]) from.data[k] = ans.entry[k]; }); if (d.heard !== undefined && ans.entry.heard === undefined) from.remove.push('heard'); }
      return [...(Object.keys(to).length ? [{patch: `contests/${cid}/contacts/${d.id}`, data: {...to, at: Date.now()}}] : []), from];
    }));
    part.forEach(d => { if (d.email) have.add(d.id); });
  }
  return todo.length;
}

// Drivers and judges. Also works out which accounts are the same person, for judge checks.
export async function sweep(env, c) {
  const p = `contests/${c.id}`, [entries, judges, contacts, push, links] = await Promise.all([...['entries', 'judges', 'contacts', 'push'].map(x => listDocs(env, `${p}/${x}`)), getDoc(env, `${p}/links/same`)]);
  const same = sameMap(entries, judges, contacts), flat = o => JSON.stringify(Object.entries(o || {}).sort());
  if (flat(same) !== flat(links?.same)) await patchDoc(env, `${p}/links/same`, {same, at: Date.now()});   // before the emails go, so nobody is unmatched in between
  const team = c.compId ? await queryEq(env, 'members', 'compId', c.compId) : [], teamMail = new Set(team.map(m => low(m.email)));
  let n = await moveDetails(env, c.id, 'entries', entries);
  const have = new Set([...contacts.filter(x => x.email).map(x => x.id), ...entries.filter(e => e.email).map(e => e.id)]);
  n += await moveDetails(env, c.id, 'judges', judges, have);
  // Phone alert records: the team's own emails stay, because sponsor updates find organizers' phones by them.
  n += await moveDetails(env, c.id, 'push', push.filter(x => x.email && !teamMail.has(low(x.email))), have);
  // Whose email is whose, for sweepStaff: their team name first, else the name they registered or judge under.
  const names = new Map(); [...withEmails([...judges, ...entries], contacts), ...team].forEach(x => { if (x.email && x.name && !x.name.includes('@')) names.set(low(x.email), x.name); });
  return {n, names};
}

// Scores, prizes, gift codes, the event itself and its competition's seasons: emails become names.
export async function sweepStaff(env, c, names) {
  const p = `contests/${c.id}`, [scores, prizes, codes, seasons] = await Promise.all([...['scores', 'prizes', 'prizeCodes'].map(x => listDocs(env, `${p}/${x}`)), c.compId ? queryEq(env, 'seasons', 'compId', c.compId) : []]);
  const list = [], ops = [];
  const short = n => { const w = String(n).trim().split(/\s+/); return w.length > 1 ? `${w[0]} ${w.at(-1)[0]}.` : w[0]; };
  const each = (kind, docs, path) => docs.forEach(d => {
    const spots = emailSpots(kind, d).map(f => { const v = at(d, f), known = names.get(low(v)), n = known ? short(known) : kind === 'prizes' && f[1] === 'who' && d.sponsor ? String(d.sponsor) : 'Organizer'; list.push({p: path(d), f, v, n}); return [f, n]; });
    if (!spots.length) return;
    const now = putAt(d, spots); ops.push({patch: path(d), data: Object.fromEntries([...new Set(spots.map(([f]) => f[0]))].map(k => [k, now[k]])), updateTime: d._updateTime});
  });
  each('scores', scores, d => `${p}/scores/${d.id}`); each('prizes', prizes, d => `${p}/prizes/${d.id}`); each('prizeCodes', codes, d => `${p}/prizeCodes/${d.id}`);
  each('contests', [c], () => p); each('seasons', seasons, d => `seasons/${d.id}`);
  if (!ops.length) return 0;
  const keep = `${p}/private/staffEmails`, old = await getDoc(env, keep);
  await patchDoc(env, keep, {list: [...(old?.list || []), ...list]});   // before anything changes, so it can always be put back
  for (let i = 0; i < ops.length; i += CHUNK) await commit(env, ops.slice(i, i + CHUNK));
  return ops.length;
}

async function putBack(env, c) {
  const p = `contests/${c.id}`, [entries, judges, contacts, kept] = await Promise.all([...['entries', 'judges', 'contacts'].map(x => listDocs(env, `${p}/${x}`)), getDoc(env, `${p}/private/staffEmails`)]);
  const by = new Map(contacts.map(x => [x.id, x])), ops = [];
  judges.filter(d => !d.email && by.get(d.id)?.email).forEach(d => ops.push({patch: `${p}/judges/${d.id}`, data: {email: by.get(d.id).email}, updateTime: d._updateTime}));
  entries.forEach(d => { const k = by.get(d.id); if (!k) return;
    const e = joinAnswers(d, k), data = {...(!d.email && k.email ? {email: k.email} : {}), ...(k.answers ? {answers: e.answers, ...(e.form ? {form: e.form} : {}), ...(k.answers.heard ? {heard: k.answers.heard} : {})} : {})};
    if (Object.keys(data).length) ops.push({patch: `${p}/entries/${d.id}`, data, updateTime: d._updateTime}); });
  if (kept?.list?.length) {
    const cols = Object.fromEntries(await Promise.all(['scores', 'prizes', 'prizeCodes'].map(async x => [x, await listDocs(env, `${p}/${x}`)]))), seasons = c.compId ? await queryEq(env, 'seasons', 'compId', c.compId) : [];
    const find = path => { const s = path.split('/'); return path === p ? c : s[0] === 'seasons' ? seasons.find(d => d.id === s[1]) : cols[s[2]]?.find(d => d.id === s[3]); };
    for (const path of new Set(kept.list.map(x => x.p))) {
      const d = find(path), spots = d ? kept.list.filter(x => x.p === path && at(d, x.f) === x.n).map(x => [x.f, x.v]) : []; if (!spots.length) continue;   // changed since by someone else: leave it
      const was = putAt(d, spots); ops.push({patch: path, data: Object.fromEntries([...new Set(spots.map(([f]) => f[0]))].map(k => [k, was[k]])), updateTime: d._updateTime});
    }
  }
  for (let i = 0; i < ops.length; i += CHUNK * 2) await commit(env, ops.slice(i, i + CHUNK * 2));
}

// The app goes live a few minutes before the database rules do, and the old rules don't fit these records.
// The new rules let anyone ask for rulesVersion/answers (which doesn't exist: 404); the old ones refuse (403).
const rulesLive = async env => (await fetch(`${base(env)}/rulesVersion/answers`)).status === 404;

export async function tidyTick(env, now, budget, cs) {
  const out = {done: [], back: []}, use = n => { budget.left -= n; return budget.left >= 0; };
  if (budget.left < TIDY_COST + 2 || !use(1)) return out;
  const off = !!(await getDoc(env, 'config/emails'))?.off;
  const again = c => { const until = eventDays(c).end ? regWindow({...c, regCloseAt: null}).until : 0; return now - c.tidyAt > DAILY && (!until || c.tidyAt < until + AFTER); };
  const todo = cs.filter(c => off ? c.tidyAt || c.emailsAt : !c.tidyAt || again(c)).sort((a, b) => !!a.tidyAt - !!b.tidyAt || (eventStart(b) || '').localeCompare(eventStart(a) || ''));
  if (!todo.length || (!off && (!use(1) || !await rulesLive(env)))) return out;
  for (const listed of todo) {
    if (budget.left < TIDY_COST) break; use(TIDY_COST);
    const id = listed.id;
    try {
      const c = await getDoc(env, `contests/${id}`); if (!c) continue;   // as it is now: the earlier jobs of this run may have changed it
      if (off) {
        await putBack(env, c); await patchDoc(env, `contests/${id}`, {}, {remove: ['emailsAt', 'tidyAt']}); out.back.push(id);
      } else {
        const {names} = await sweep(env, c); await sweepStaff(env, c, names);
        await patchDoc(env, `contests/${id}`, {emailsAt: c.emailsAt || now, tidyAt: now}); out.done.push(id);
      }
    } catch (e) { console.warn('tidy', id, e.message); }   // someone saved meanwhile: the next run does it
  }
  return out;
}
