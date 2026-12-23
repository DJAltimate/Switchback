// Saving a driver's or judge's own record with their email and form answers kept apart from it (see lib/contacts.js),
// reading them back together, the names saved for who did something, and the admin's switch for older records.
import {splitAnswers, hasAnswers, joinAnswers} from './lib/contacts.js';
let G = {};
export function initContacts(g) { G = g;   // {db, toast, name: () => the signed-in person's name}
  document.addEventListener('click', e => { const t = e.target.closest?.('[data-em]'); if (t) click(t).catch(x => G.toast('Could not do that: ' + (x.message || x))); });
}

// Who did something, for shared records: "Pat H.", or in full for the team's own records.
export const publicName = () => { const w = staffName().split(/\s+/); return w.length > 1 ? `${w[0]} ${w.at(-1)[0]}.` : w[0]; };
export const staffName = () => String(G.name?.() || '').trim() || 'Organizer';

// A driver's own registration, answers included.
export async function getMine(db, cid, uid) {
  const e = await db.get(`contests/${cid}/entries/${uid}`); if (!e) return null;
  return joinAnswers(e, await db.get(`contests/${cid}/contacts/${uid}`).catch(() => null));
}
// The answers just saved on this device, by event and person: the registration can come back before the contact record does.
const JUST = new Map(), newest = (cid, uid, k) => { const j = JUST.get(`${cid}/${uid}`); return j && !(k?.at >= j.at) ? {...k, ...j} : k; };
// The same, kept up to date. Waits a moment for both, so a form isn't filled in from half of it.
export function watchMine(db, cid, uid, cb) {
  let e, k, late = false; const go = () => { if (e !== undefined && (k !== undefined || !e || late)) cb(joinAnswers(e, newest(cid, uid, k))); };
  const t = setTimeout(() => { late = true; if (k === undefined) go(); }, 2500), a = db.watch(`contests/${cid}/entries/${uid}`, x => { e = x; go(); }), b = db.watch(`contests/${cid}/contacts/${uid}`, x => { k = x; go(); });
  return () => { clearTimeout(t); a(); b(); };
}

// Both records are saved together or not at all.
// full = doc has every form answer (so a cleared one is cleared); otherwise saved answers it doesn't mention are kept.
// wait = 'patient': only returns once the server has saved it (see store.js batch).
export async function saveWithEmail(db, cid, uid, email, path, doc, full = false, wait = false) {
  const {email: _e, ...rest} = doc;
  if (!email) return db.set(path, rest, false);
  const {entry, answers} = splitAnswers(rest), at = Date.now(), key = `${cid}/${uid}`, ans = full || hasAnswers(rest) ? {answers} : {};
  if (ans.answers) JUST.set(key, {answers, at});
  try { await db.batch([{path, set: entry}, {path: `contests/${cid}/contacts/${uid}`, fields: {email, at, ...ans}}], wait); }
  catch (e) {
    JUST.delete(key);
    if (!/permission/i.test(`${e?.code} ${e?.message}`)) throw e;
    // The database rules are published a few minutes after the app itself: until then, save the way they expect. The server moves them later.
    await (wait ? db.batch([{path, set: {...rest, email}}], wait) : db.set(path, {...rest, email}, false));
  }
}

// ---- admin: existing emails (Bug reports page) ----
export async function emailsBox(box) {
  box.hidden = false; box.textContent = 'Loading\u2026';
  const [s, cs] = await Promise.all([G.db().get('config/emails'), G.db().list('contests')]), off = !!s?.off, n = cs.filter(c => c.tidyAt || (off && c.emailsAt)).length;
  box.innerHTML = off
    ? `<b>Driver emails and form answers: moved back.</b> ${n ? `${n} event${n === 1 ? '' : 's'} still to do; the server does this within about 10 minutes.` : 'They\u2019re in the registrations again, so every moderator\u2019s phone can load them.'}<br><button class="btn sm" data-em="on">Protect them again</button>`
    : `<b>Driver emails and form answers: ${n < cs.length ? `${n} of ${cs.length} events protected` : 'protected in every event'}.</b> ${n < cs.length ? 'The server works through the rest, every 10 minutes. ' : ''}Once protected, only organizers and moderators with \u201cDriver contact details\u201d can load them.<br><button class="btn sm" data-em="off">Undo: put them back in the registrations</button>`;
}
async function click(t) {
  const off = t.dataset.em === 'off';
  if (off && !confirm('Put drivers\u2019 emails and form answers back in their registrations, and staff emails back in older records? Every moderator\u2019s phone could load them again. Only needed if something stopped working.')) return;
  await G.db().set('config/emails', {off, at: Date.now()}, false); await emailsBox(document.getElementById('bgtest'));
}
