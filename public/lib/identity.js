// Who a judge (or any signed-in helper) really is. Pure logic, no browser or Firebase code, so it can be tested in Node.
//
// Signing in with Google hands the app the Google account's display name. That is often a nickname, an old name,
// or someone else's name on a shared family Gmail, and it is not what the person typed when they registered.
// It can also be a different account from the one they registered with (email code on one address, Google on another).
// Judging rules (never your own run, never your own family) must not go by that Google name, so:
//  - the name a judge shows under is the name they chose: My garage first + last, else their registration, else Google;
//  - two accounts are the same person when they carry the same email address;
//  - the name the rules compare is the registered name of that person, found by account or by email.

export const normEmail = e => String(e || '').trim().toLowerCase();
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();

// The name to show for the signed-in person, in order of what they chose themselves.
export function chosenName({profile, entry, authName, email} = {}) {
  const typed = clean(`${profile?.first || ''} ${profile?.last || ''}`);
  return typed || clean(entry?.name) || clean(authName) || String(email || '').split('@')[0] || 'Judge';
}

// Looks up people in one contest by account id. entries = registrations ({id, name, email});
// contacts = drivers' and judges' emails ({id, email}), for people who may see them; same = {account: main account} for
// accounts that share an email, worked out by the server for people who may not (lib/contacts.js).
// judges = PIN unlocks ({id, name, email}); seats = seat docs ({lead: {uid, name, email}, second: ...}).
export function makeIdentity({entries = [], judges = [], seats = [], me = null, contacts = [], same = {}} = {}) {
  const linked = (a, b) => !!same?.[a] && same[a] === same[b];
  const seated = seats.flatMap(s => [s?.lead, s?.second]).filter(x => x?.uid);
  // Each account's email: from its contact record, else an older registration or judge record that still has it.
  const mail = new Map(); [...seated.map(x => [x.uid, x.email]), ...[...judges, ...entries, ...(contacts || [])].map(x => [x.id, x.email])].forEach(([id, em]) => { if (normEmail(em)) mail.set(id, normEmail(em)); });
  const emailOf = uid => {
    if (!uid) return '';
    if (me?.uid === uid && me.email) return normEmail(me.email);
    return mail.get(uid) || '';
  };
  // The registration this account belongs to: its own, or one made with the same email from another account.
  const entryOf = uid => {
    if (!uid) return null;
    const own = entries.find(e => e.id === uid);
    if (own) return own;
    const em = emailOf(uid);
    return (em && entries.find(e => emailOf(e.id) === em)) || entries.find(e => linked(e.id, uid)) || null;
  };
  // One key per person: the registration's account when there is one, so a Google account and an email-code
  // account with the same address count as one driver/judge.
  const personKey = uid => entryOf(uid)?.id || uid;
  const samePerson = (a, b) => !!a && !!b && (a === b || linked(a, b) || personKey(a) === personKey(b) || (!!emailOf(a) && emailOf(a) === emailOf(b)));
  const nameOf = uid => entryOf(uid)?.name || judges.find(j => j.id === uid)?.name || seated.find(x => x.uid === uid)?.name || '';
  return {emailOf, entryOf, personKey, samePerson, nameOf};
}
