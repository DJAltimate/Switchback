// Saving a driver's or judge's own record with their email kept apart from it (see lib/contacts.js), and the admin's
// switch for the emails that were already in older registrations.
let G = {};
export function initContacts(g) { G = g;   // {db, toast}
  document.addEventListener('click', e => { const t = e.target.closest?.('[data-em]'); if (t) click(t).catch(x => G.toast('Could not do that: ' + (x.message || x))); });
}

// Both records are saved together or not at all.
export async function saveWithEmail(db, cid, uid, email, path, doc) {
  const {email: _e, ...rest} = doc;
  if (!email) return db.set(path, rest, false);
  try { await db.batch([{path, set: rest}, {path: `contests/${cid}/contacts/${uid}`, set: {email, at: Date.now()}}]); }
  catch (e) {
    if (!/permission/i.test(`${e?.code} ${e?.message}`)) throw e;
    // The database rules are published a few minutes after the app itself: until then, save the way they expect. The server moves the email.
    await db.set(path, {...rest, email}, false);
  }
}

// ---- admin: existing emails (Bug reports page) ----
export async function emailsBox(box) {
  box.hidden = false; box.textContent = 'Loading\u2026';
  const [s, cs] = await Promise.all([G.db().get('config/emails'), G.db().list('contests')]), n = cs.filter(c => c.emailsAt).length, off = !!s?.off;
  box.innerHTML = off
    ? `<b>Driver emails: moved back.</b> ${n ? `${n} event${n === 1 ? '' : 's'} still to do; the server does this within about 10 minutes.` : 'Older registrations have their emails in them again, so every moderator\u2019s phone can load them.'}<br><button class="btn sm" data-em="on">Protect them again</button>`
    : `<b>Driver emails: ${n < cs.length ? `${n} of ${cs.length} events protected` : 'protected in every event'}.</b> ${n < cs.length ? 'The server works through the rest, every 10 minutes. ' : ''}Once protected, only organizers and moderators with \u201cDriver contact details\u201d can load them.<br><button class="btn sm" data-em="off">Undo: put them back in the registrations</button>`;
}
async function click(t) {
  const off = t.dataset.em === 'off';
  if (off && !confirm('Put drivers\u2019 emails back in their registrations? Every moderator\u2019s phone could load them again. Only needed if something stopped working.')) return;
  await G.db().set('config/emails', {off, at: Date.now()}, false); await emailsBox(document.getElementById('bgtest'));
}
