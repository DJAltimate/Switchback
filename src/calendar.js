// POST /api/calendar: keeps drivers' calendar entries in step with the event.
//  {cid, idToken, mode: 'cancel'}: the signed-in driver withdrew, so their invite is cancelled.
//  {cid, idToken, mode: 'update', from?}: an organizer changed the dates, times or place, so every registered driver
//   gets the updated invite (same UIDs, higher SEQUENCE). Sent one email at a time (Resend's batch send has no
//   attachments) in pages of 35 to stay inside the Worker's request budget; the page asks again with `next`.
import {fromFirestore, calAttach} from './confirm.js';
import {mailLimited} from './signinlink.js';
import {withEmails} from '../public/lib/contacts.js';
import {practiceNote} from '../public/lib/practice.js';
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
const base = env => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const PAGE = 35;
async function send(env, to, subject, html, extra) {
  const r = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'},
    body: JSON.stringify({from: env.MAIL_FROM, to: [to], subject, html, ...extra})});
  return r.status;
}
export async function onCalendar({request, env}) {
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const {cid, idToken, mode} = b || {}, from = Math.max(0, Number(b?.from) || 0);
  if (!/^[\w-]{1,80}$/.test(cid || '') || !idToken || !['cancel', 'update'].includes(mode)) return json({error: 'bad request'}, 400);
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return json({sent: 0, error: 'Email is not set up.'});
  const site = new URL(request.url).origin, auth = {authorization: 'Bearer ' + idToken};
  const cr = await fetch(base(env) + 'contests/' + cid); if (!cr.ok) return json({error: 'event not found'}, 404);
  const c = {id: cid, ...fromFirestore(await cr.json())};
  if (mode === 'cancel') {
    let uid = '', email = ''; try { const t = JSON.parse(atob(idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); uid = t.user_id || ''; email = t.email || ''; } catch (e) {}
    if (!/^[\w-]{1,128}$/.test(uid)) return json({error: 'not signed in'}, 401);
    const er = await fetch(`${base(env)}contests/${cid}/entries/${uid}`, {headers: auth});   // Firestore checks the token
    if (!er.ok) return json({error: 'entry not found'}, er.status === 403 ? 403 : 404);
    const e = {uid, email, ...fromFirestore(await er.json())};
    if (!e.withdrawn || !e.email || await mailLimited(env, uid)) return json({sent: 0});
    const st = await send(env, e.email, `Cancelled: ${c.name}`, `<div style="font-family:system-ui,sans-serif">${practiceNote(c)}<p>You withdrew from <b>${esc(c.name)}</b>, so it's been taken off your calendar.</p><p>Changed your mind? <a href="${site}/#/c/${cid}/register">Register again</a> while registration is open.</p></div>`, calAttach(c, e, cid, site, env, 'CANCEL'));
    return json({sent: st >= 200 && st < 300 ? 1 : 0});
  }
  // update: organizers only (drivers' emails are readable only by them and moderators allowed to see emails)
  const read = async col => { const out = []; let page = ''; do {
    const r = await fetch(`${base(env)}contests/${cid}/${col}?pageSize=300${page ? '&pageToken=' + page : ''}`, {headers: auth});
    if (!r.ok) throw Object.assign(new Error('read ' + r.status), {status: r.status});
    const d = await r.json(); (d.documents || []).forEach(x => out.push({id: x.name.split('/').pop(), ...fromFirestore(x)})); page = d.nextPageToken || '';
  } while (page); return out; };
  let all; try { all = await Promise.all([read('entries'), read('contacts')]); } catch (x) { return json({error: x.status === 403 ? 'organizers only' : x.message}, x.status === 403 ? 403 : 500); }
  const list = withEmails(...all).map(e => ({...e, uid: e.id})).filter(e => !e.withdrawn && e.email).sort((a, b) => a.uid.localeCompare(b.uid)), slice = list.slice(from, from + PAGE);
  let sent = 0, error = '';
  for (const e of slice) {
    const st = await send(env, e.email, `Updated: ${c.name}`, `<div style="font-family:system-ui,sans-serif">${practiceNote(c)}<p>The date, time or place for <b>${esc(c.name)}</b> changed. The attached invite updates it on your calendar.</p><p><a href="${site}/#/c/${cid}/info">See the event</a></p></div>`, calAttach(c, e, cid, site, env, 'REQUEST'));
    if (st >= 200 && st < 300) sent++; else if (st === 429) { error = 'The email plan’s daily limit is reached. Press Send again tomorrow.'; break; } else error = 'Email service said ' + st;
  }
  const next = from + PAGE < list.length && !error.includes('limit') ? from + PAGE : null;
  return json({sent, total: list.length, next, error});
}
