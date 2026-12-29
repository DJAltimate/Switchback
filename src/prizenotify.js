// POST /api/prize-notify {cid, idToken, classId?, special?, resend?, test?}: tells winners what they won, for one class or
// award. Winners normally hear in the results and prizes email (resultsmail.js); this is for telling them sooner, or late changes.
// One email per winner (all their prizes in that class or award, e-gift codes with terms and expiry included) and a
// phone alert on devices where they turned alerts on for this event. Only an organizer can send: entries, push
// subscriptions and gift codes are read with the caller's own sign-in, which Firestore allows only for staff.
// Sent prizes are recorded on the event as prizeNotified {prizeId: time} and prizeNotifiedTo {prizeId: who}, so a second
// press only sends new ones, and a prize that changed hands counts as new.
import {fromFirestore} from './confirm.js';
import {withEmails} from '../public/lib/contacts.js';
import {sendOne} from './push.js';
import {awardLabel, prizeRow, isTold, winKey} from '../public/lib/resultsmail.js';
import {practiceNote, practiceTitle} from '../public/lib/practice.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
const base = env => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/`;
async function listAs(env, path, token) {
  const out = []; let page = '';
  do {
    const r = await fetch(`${base(env)}${path}?pageSize=300${page ? '&pageToken=' + page : ''}`, {headers: token ? {authorization: 'Bearer ' + token} : {}});
    if (!r.ok) throw Object.assign(new Error('read ' + path + ' ' + r.status), {status: r.status});
    const d = await r.json(); (d.documents || []).forEach(x => out.push({id: x.name.split('/').pop(), ...fromFirestore(x)})); page = d.nextPageToken || '';
  } while (page);
  return out;
}
export function winnerEmail(c, entry, prizes, codes, site) {
  const first = esc(String(entry.name || '').split(' ')[0] || 'there'), award = awardLabel(c, prizes[0]);
  const ship = prizes.some(p => ['ship', 'owed'].includes(p.handoff)), picked = prizes.every(p => p.handoff === 'picked');
  return `<div style="font-family:system-ui,sans-serif;max-width:600px">${practiceNote(c)}
  <h2>Congratulations, you won ${esc(award)}!</h2>
  <p>Hi ${first}, here’s what you won at <b>${esc(c.name)}</b>:</p>
  <table style="border-collapse:collapse;width:100%">${prizes.map(p => prizeRow(c, p, codes[p.id])).join('')}</table>
  <p>${picked ? 'You’ve already picked up your prize. Enjoy!' : ship ? `We’ll ship it to you. Please check your shipping address in <a href="${site}/#/me">My garage → My prizes</a>.` : prizes.every(p => p.kind === 'egift') ? 'Your code is above, and it’s also saved in My garage.' : 'Pick it up at the prize table. If you’ve already left, reply to this email and we’ll sort it out.'}</p>
  <p><a href="${site}/#/me">See your prizes in My garage</a> &middot; <a href="${site}/#/c/${c.id}/results">Full results</a></p></div>`;
}

// The scope of one press: a class, a special award or one Best in Show scale.
export async function onPrizeNotify({request, env}) {
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const {cid, idToken, classId, special, bis, resend, test} = b || {};
  if (!/^[\w-]{1,80}$/.test(cid || '') || !idToken) return json({error: 'bad request'}, 400);
  let entries, codesL, pushes, contacts;
  try { [entries, codesL, pushes, contacts] = await Promise.all([listAs(env, `contests/${cid}/entries`, idToken), listAs(env, `contests/${cid}/prizeCodes`, idToken).catch(() => []), listAs(env, `contests/${cid}/push`, idToken).catch(() => []), listAs(env, `contests/${cid}/contacts`, idToken).catch(() => [])]); entries = withEmails(entries, contacts); }
  catch (e) { return json({error: e.status === 403 ? 'organizers only' : e.message}, e.status === 403 ? 403 : 500); }
  const [cr, prizesAll] = await Promise.all([fetch(base(env) + 'contests/' + cid).then(r => r.json()), listAs(env, `contests/${cid}/prizes`)]);
  const c = {id: cid, ...fromFirestore(cr)}, site = new URL(request.url).origin;
  const inScope = p => classId ? p.award?.type === 'place' && p.award.classId === classId : special ? p.award?.type === 'special' && p.award.title === special : bis ? p.award?.type === 'bis' && p.award.scale === bis : true;
  const prizes = prizesAll.filter(p => inScope(p) && p.winner?.uid && (resend || test || !isTold(c, p)));
  const codes = Object.fromEntries(codesL.map(k => [k.id, k]));
  const byUid = new Map(); prizes.forEach(p => byUid.set(p.winner.uid, [...(byUid.get(p.winner.uid) || []), p]));
  let me = ''; try { me = JSON.parse(atob(idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || ''; } catch (e) {}
  const msgs = [], targets = [];
  for (const [uid, ps] of byUid) {
    const e = entries.find(x => x.id === uid); if (!e?.email) continue;
    ps.sort((a, b) => (a.award?.place || 9) - (b.award?.place || 9));
    msgs.push({from: env.MAIL_FROM, to: [test ? me : e.email], subject: `${test ? '[Test] ' : ''}You won ${awardLabel(c, ps[0])} at ${c.name}`, html: winnerEmail(c, e, ps, codes, site)});
    targets.push({uid, ps});
    if (test) break;
  }
  let sent = 0, alerts = 0, error = '';
  if (msgs.length && env.RESEND_API_KEY && env.MAIL_FROM) {
    const r = await fetch('https://api.resend.com/emails/batch', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'}, body: JSON.stringify(msgs.slice(0, 100))});
    if (r.ok) sent = Math.min(100, msgs.length);
    else { const t = await r.text(); error = r.status === 429 ? 'The email plan’s daily limit is reached. Send again tomorrow; nobody already emailed gets a second copy.' : 'Email service said ' + r.status + ': ' + t.slice(0, 160); }
  } else if (msgs.length) error = 'Email is not set up (RESEND_API_KEY, MAIL_FROM), so only phone alerts were sent.';
  // Phone alerts (skipped for a test send).
  if (!test && env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
    for (const {uid, ps} of targets.slice(0, 25)) {
      const subs = Object.values(pushes.find(x => x.id === uid)?.subs || {}).filter(s => s?.endpoint && /^https:\/\//.test(s.endpoint)).slice(0, 3);
      for (const s of subs) { try { const st = await sendOne(env, s, {title: practiceTitle(c, `You won ${awardLabel(c, ps[0])}!`), body: `${ps.map(p => p.title).join(' + ').slice(0, 120)}. Tap to see your prize.`, tag: 'prize-' + cid, url: `${site}/#/me`}); if (st >= 200 && st < 300) alerts++; } catch (e) {} }
    }
  }
  // Record what was sent (emails that went out, or alerts when email isn't set up).
  if (!test && (sent || (!env.RESEND_API_KEY && alerts))) {
    const ps = targets.slice(0, sent || targets.length).flatMap(t => t.ps), now = Date.now();
    const qs = ps.flatMap(p => ['prizeNotified', 'prizeNotifiedTo'].map(f => 'updateMask.fieldPaths=' + encodeURIComponent(f + '.`' + p.id + '`'))).join('&');
    const fields = {prizeNotified: {mapValue: {fields: Object.fromEntries(ps.map(p => [p.id, {integerValue: String(now)}]))}}, prizeNotifiedTo: {mapValue: {fields: Object.fromEntries(ps.map(p => [p.id, {stringValue: winKey(p.winner)}]))}}};
    await fetch(`${base(env)}contests/${cid}?${qs}`, {method: 'PATCH', headers: {authorization: 'Bearer ' + idToken, 'content-type': 'application/json'}, body: JSON.stringify({fields})}).catch(() => {});
  }
  return json({winners: byUid.size, emailed: sent, alerts, error, test: !!test});
}
