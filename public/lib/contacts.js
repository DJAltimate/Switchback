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
