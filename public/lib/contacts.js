// Drivers' emails live apart from their registrations, in contests/{cid}/contacts/{uid} = {email, at}: only the driver,
// the event's organizers, and moderators with "Driver contact details" can read them. Registrations and judge records
// saved by an older copy of the app still carry an email until the server moves it (src/contacts.js), so everything that
// needs emails looks in both places. Pure logic, shared by the app and the server.
const norm = e => String(e || '').trim().toLowerCase();

// Records (registrations or judges) with each person's email filled in from their contact record.
export function withEmails(list, contacts) {
  const by = new Map((contacts || []).map(c => [c.id, c.email]));
  return (list || []).map(x => by.get(x.id) ? {...x, email: by.get(x.id)} : x);
}

// Accounts that share an email are one person (someone who registered with an email code but judges with Google).
// Returns {account: that person's main account} for those only, with no emails in it, so moderators who can't see emails
// still get the "never judge your own run" checks right. The registered account is the main one.
export function sameMap(entries, judges, contacts) {
  const groups = new Map(), registered = new Set((entries || []).map(e => e.id));
  const all = withEmails([...new Map([...(judges || []), ...(entries || [])].map(x => [x.id, x])).values()], contacts);
  all.forEach(x => { const em = norm(x.email); if (em) groups.set(em, [...(groups.get(em) || []), x.id]); });
  const out = {};
  for (const ids of groups.values()) { if (ids.length < 2) continue; ids.sort((a, b) => registered.has(b) - registered.has(a) || a.localeCompare(b)); ids.forEach(id => { out[id] = ids[0]; }); }
  return out;
}

// ---- form answers ----
// What a driver typed on the registration form is kept in the contact record too ({..., answers}). Only the answer to
// "have you been to one of these before?" stays on the registration, because the check-in desk asks and shows it.
const OPEN = ['prev'], only = (o, keep) => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => OPEN.includes(k) === keep && v !== undefined));
const typed = v => v !== undefined && v !== null && v !== '';
const heardOf = e => (String(e.id || e.uid || '').startsWith('walk-') ? '' : e.heard || e.form?.heard || '');
export const hasAnswers = e => !!e && (typed(heardOf(e)) || [e.answers, e.form?.answers].some(a => Object.values(only(a, false)).some(typed)));
// {entry: the registration without them, answers: for the contact record}
export function splitAnswers(e) {
  const {heard: _h, ...entry} = e, h = heardOf(e), answers = {...(h ? {heard: h} : {}), ...only(e.form?.answers, false), ...only(e.answers, false)};
  if (e.heard !== undefined && !h) entry.heard = e.heard;   // a walk-in's "Walk-in", or nothing
  if (e.answers) entry.answers = only(e.answers, true);
  if (e.form) { const {heard: _f, ...form} = e.form; entry.form = form; if (form.answers) form.answers = only(form.answers, true); }
  return {entry, answers};
}
// The registration as its driver (or an organizer) sees it: answers back in place.
export function joinAnswers(entry, contact) {
  if (!entry || !contact?.answers) return entry;
  const a = {...contact.answers, ...(entry.answers || {})};
  return {...entry, answers: a, ...(entry.form ? {form: {...entry.form, answers: {...a, ...(entry.form.answers || {})}}} : {})};
}

// ---- staff and sponsor names ----
// Scores, prizes, seasons and events say who did something by name.
// SPOTS: where that is, as paths inside each kind of record.
const SPOTS = {
  scores: d => [['editedBy'], ...(d.history || []).map((_, i) => ['history', i, 'by'])],
  prizes: () => [['make', 'who'], ['make', 'received', 'by']],
  prizeCodes: () => [['by']],
  contests: () => [['payTo', 'name']],
  seasons: d => Object.keys(d.ties || {}).map(k => ['ties', k, 'by'])
};
export const at = (d, path) => path.reduce((o, k) => o?.[k], d);
export const emailSpots = (kind, d) => SPOTS[kind](d).filter(p => /\S@\S/.test(String(at(d, p) || '')));
// A copy of the record with those places changed: spots = [[path, value]].
export function putAt(d, spots) {
  const out = structuredClone(d); spots.forEach(([p, v]) => { const o = at(out, p.slice(0, -1)); if (o) o[p.at(-1)] = v; }); return out;
}
