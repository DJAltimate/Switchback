// POST /api/apply    {appId, idToken}  - the applicant tells admins a new application arrived.
// POST /api/decision {appId, idToken}  - an admin tells the applicant it was approved or declined.
// Uses FIREBASE_API_KEY, FIREBASE_PROJECT_ID, RESEND_API_KEY, MAIL_FROM, and ADMIN_EMAIL (falls back to BUG_EMAIL).
import {fromFirestore} from './confirm.js';
import {mailLimited} from './signinlink.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});

async function who(env, idToken) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${env.FIREBASE_API_KEY}`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({idToken})});
  return r.ok ? (await r.json()).users?.[0] || null : null;
}
const fsUrl = (env, path) => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${path}`;
// Reads with the caller's own token, so Firestore's rules decide what they may see.
async function read(env, path, idToken) {
  const r = await fetch(fsUrl(env, path), {headers: {authorization: 'Bearer ' + idToken}});
  return r.ok ? fromFirestore(await r.json()) : null;
}
async function send(env, to, subject, html, replyTo) {
  const r = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'},
    body: JSON.stringify({from: env.MAIL_FROM, to: [to], subject, html, ...(replyTo ? {reply_to: replyTo} : {})})});
  return r.ok;
}
export function applicationEmail(a, site) {
  if (a.kind === 'coorg') return `<div style="font-family:system-ui,sans-serif;max-width:600px"><h2>Co-organizer request: ${esc(a.compName)}</h2>
  <p><b>${esc(a.name)}</b> (${esc(a.email)}) asks to add <b>${esc(a.inviteEmail)}</b>${a.inviteName ? ` (${esc(a.inviteName)})` : ''} as an organizer.</p>${a.about ? `<p style="white-space:pre-wrap">${esc(a.about)}</p>` : ''}
  <p><a href="${site}/#/admin">Review it in Switchback</a></p></div>`;
  return `<div style="font-family:system-ui,sans-serif;max-width:600px"><h2>New competition application: ${esc(a.compName)}</h2>
  <p><b>${esc(a.name)}</b> (${esc(a.email)})<br>${esc(a.where)}${a.website ? `<br>${esc(a.website)}` : ''}</p>
  <p>Rules: ${esc(a.rules)} &middot; ${esc(a.often)}</p><p style="white-space:pre-wrap">${esc(a.about)}</p>
  <p><a href="${site}/#/admin">Review it in Switchback</a></p></div>`;
}
export function decisionEmail(a, site) {
  if (a.kind === 'coorg') return a.status === 'approved'
    ? `<div style="font-family:system-ui,sans-serif;max-width:600px"><h2>${esc(a.inviteEmail)} is now a co-organizer</h2><p>Hi ${esc(String(a.name || '').split(' ')[0])}, ${esc(a.inviteEmail)} can now run ${esc(a.compName)} with you once they sign in with that email.</p><p><a href="${site}/#/k/${encodeURIComponent(a.compId || '')}">Open ${esc(a.compName)}</a></p></div>`
    : `<div style="font-family:system-ui,sans-serif;max-width:600px"><h2>About your co-organizer request</h2><p>Hi ${esc(String(a.name || '').split(' ')[0])}, ${esc(a.inviteEmail)} wasn't added as a co-organizer of ${esc(a.compName)}.</p>${a.reason ? `<p style="white-space:pre-wrap">${esc(a.reason)}</p>` : ''}</div>`;
  return a.status === 'approved'
    ? `<div style="font-family:system-ui,sans-serif;max-width:600px"><h2>${esc(a.compName)} is approved</h2><p>Hi ${esc(String(a.name).split(' ')[0])}, your competition is set up on Switchback and you're its organizer.</p>
      <p>Sign in with this email address, open your competition and press <b>New event</b> to set up your first event: dates, classes, scoring and registration.</p>
      <p><a href="${site}/#/k/${encodeURIComponent(a.compId || '')}">Open ${esc(a.compName)}</a></p></div>`
    : `<div style="font-family:system-ui,sans-serif;max-width:600px"><h2>About your application for ${esc(a.compName)}</h2><p>Hi ${esc(String(a.name).split(' ')[0])}, thanks for applying. We aren't able to set up this competition right now.</p>
      ${a.reason ? `<p style="white-space:pre-wrap">${esc(a.reason)}</p>` : ''}<p>You're welcome to reply to this email with questions.</p></div>`;
}
export async function onApplyPost({request, env}) {
  try {
    const {appId, idToken} = await request.json(); if (!/^[\w-]+$/.test(appId || '') || !idToken) return json({error: 'bad request'}, 400);
    const u = await who(env, idToken); if (!u) return json({error: 'not signed in'}, 401);
    const a = await read(env, 'applications/' + appId, idToken); if (!a || a.uid !== u.localId) return json({error: 'not found'}, 404);
    const to = env.ADMIN_EMAIL || env.BUG_EMAIL; if (!to || !env.RESEND_API_KEY || !env.MAIL_FROM) return json({sent: false, reason: 'email not configured'});
    if (await mailLimited(env, u.localId, 'a', 5)) return json({sent: false, reason: 'too many in the last hour'});
    const ok = await send(env, to, a.kind === 'coorg' ? `[Switchback] Co-organizer request: ${a.compName}` : `[Switchback] Application: ${a.compName}`, applicationEmail(a, new URL(request.url).origin), a.email);
    return json({sent: ok});
  } catch (e) { return json({error: 'server error'}, 500); }
}
export async function onDecisionPost({request, env}) {
  try {
    const {appId, idToken} = await request.json(); if (!/^[\w-]+$/.test(appId || '') || !idToken) return json({error: 'bad request'}, 400);
    const u = await who(env, idToken); if (!u) return json({error: 'not signed in'}, 401);
    const isAdmin = await read(env, 'admins/' + u.localId, idToken); if (!isAdmin) return json({error: 'admins only'}, 403);
    const a = await read(env, 'applications/' + appId, idToken); if (!a || !['approved', 'declined'].includes(a.status)) return json({error: 'not decided'}, 400);
    if (!env.RESEND_API_KEY || !env.MAIL_FROM) return json({sent: false, reason: 'email not configured'});
    const ok = await send(env, a.email, a.kind === 'coorg' ? `Co-organizer request for ${a.compName}: ${a.status}` : a.status === 'approved' ? `${a.compName} is approved on Switchback` : `Your Switchback application for ${a.compName}`, decisionEmail(a, new URL(request.url).origin), env.ADMIN_EMAIL || env.BUG_EMAIL);
    return json({sent: ok});
  } catch (e) { return json({error: 'server error'}, 500); }
}
