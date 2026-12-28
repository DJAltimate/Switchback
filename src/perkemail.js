// POST /api/perk-email {cid, uid, idToken}: emails a driver the event's discount codes when they're checked in
// (prizes phase 5). Organizers only: the entry and the codes are read with the caller's own sign-in, which Firestore
// allows only for staff. The entry is marked perkMailed so a driver gets the email once.
import {fromFirestore} from './confirm.js';
import {hasSA} from './gfs.js';
import {emailOf} from './contacts.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
const base = env => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/`;

export function perkEmail(c, entry, perks, site) {
  const first = esc(String(entry.name || '').split(' ')[0] || 'there');
  return `<div style="font-family:system-ui,sans-serif;max-width:600px">
  <h2>Thanks for coming to ${esc(c.name)}!</h2>
  <p>Hi ${first}, here ${perks.length === 1 ? 'is a discount code' : 'are discount codes'} for everyone who entered:</p>
  ${perks.map(p => `<div style="margin:10px 0;padding:10px 12px;background:#f4efe6;border-radius:8px"><b>${esc(p.title)}</b>${p.sponsor ? ` <span style="color:#666">from ${esc(p.sponsor)}</span>` : ''}
    <div style="font-family:monospace;font-size:18px;font-weight:700;margin-top:4px">${esc(p.code)}</div>${p.details ? `<div style="color:#666;font-size:13px">${esc(p.details)}</div>` : ''}${p.expires ? `<div style="color:#666;font-size:13px">Use by ${esc(p.expires)}</div>` : ''}</div>`).join('')}
  <p>They’re also in <a href="${site}/#/me">My garage</a> any time.</p></div>`;
}

export async function onPerkEmail({request, env}) {
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const {cid, uid, idToken} = b || {};
  if (!/^[\w-]{1,80}$/.test(cid || '') || !/^[\w-]{1,128}$/.test(uid || '') || !idToken) return json({error: 'bad request'}, 400);
  const auth = {authorization: 'Bearer ' + idToken};
  const er = await fetch(`${base(env)}contests/${cid}/entries/${uid}`, {headers: auth});
  if (!er.ok) return json({error: er.status === 403 ? 'organizers only' : 'entry ' + er.status}, er.status === 403 ? 403 : 404);
  const entry = fromFirestore(await er.json());
  if (!entry.present || entry.perkMailed) return json({sent: 0});
  // Check-in moderators may send this without being able to see the address, so the server looks it up.
  const to = entry.email || (hasSA(env) ? await emailOf(env, cid, {id: uid}).catch(() => '') : ''); if (!to) return json({sent: 0});
  const pr = await fetch(`${base(env)}contests/${cid}/perks?pageSize=50`, {headers: auth});
  if (!pr.ok) return json({error: 'perks ' + pr.status}, 500);
  const perks = ((await pr.json()).documents || []).map(x => fromFirestore(x)).filter(p => p.code);
  if (!perks.length) return json({sent: 0});
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return json({sent: 0, error: 'Email is not set up.'});
  const c = {id: cid, ...fromFirestore(await (await fetch(base(env) + 'contests/' + cid)).json())}, site = new URL(request.url).origin;
  if (c.practice) return json({sent: 0});   // a practice gives out no real codes
  const r = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'},
    body: JSON.stringify({from: env.MAIL_FROM, to: [to], subject: `Your discount code${perks.length > 1 ? 's' : ''} from ${c.name}`, html: perkEmail(c, entry, perks, site)})});
  if (!r.ok) return json({sent: 0, error: 'Email service said ' + r.status}, 502);
  await fetch(`${base(env)}contests/${cid}/entries/${uid}?updateMask.fieldPaths=perkMailed`, {method: 'PATCH', headers: {...auth, 'content-type': 'application/json'},
    body: JSON.stringify({fields: {perkMailed: {integerValue: String(Date.now())}}})}).catch(() => {});
  return json({sent: 1});
}
