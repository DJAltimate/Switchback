// POST /api/signin-link {email, continueUrl}: sends the email sign-in link from our own address through Resend,
// instead of Firebase's noreply@…firebaseapp.com, which iCloud, Gmail and Outlook often file as junk or hold up.
// Firebase still makes the link (Identity Toolkit, returnOobLink), so signing in works exactly as before.
// Needs the service account to have the "Firebase Authentication Admin" role. If anything here can't send
// (no role yet, email limit reached), the answer is {fallback: true} and the page asks Firebase to send it instead.
// Limits: one link per address a minute, 8 an hour from one connection (sign-in links can't be used to spam people).
import {gToken, getDoc, patchDoc, hasSA, customToken} from './gfs.js';
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
export const okEmail = e => typeof e === 'string' && e.length <= 254 && /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(e);

export function signinEmail(link, site, code) {
  return `<div style="font-family:system-ui,sans-serif;max-width:560px">
  <h2>Sign in to Switchback</h2>
  <p>Tap the button to finish signing in. The link works once and expires in about an hour.</p>
  <p><a href="${esc(link)}" style="display:inline-block;background:#c4501b;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:700">Sign in</a></p>
  ${code ? `<p>Using Switchback from your home screen? Type this code in the app instead (it works for 10 minutes):</p>
  <p style="font-size:30px;font-weight:700;letter-spacing:6px;font-family:monospace">${esc(code.slice(0, 3))} ${esc(code.slice(3))}</p>` : ''}
  <p style="color:#666;font-size:13px">On a phone, open it in the same browser you asked for the link from. If it asks, type your email again.</p>
  <p style="color:#666;font-size:12px">Didn't ask to sign in? Ignore this email; nothing happens without the link.<br>${esc(site.replace(/^https?:\/\//, ''))}</p></div>`;
}
// Read, then change, only if nobody else changed it in between (then look again): requests sent at the same moment each
// count. change(doc or null) returns the fields to save, or null to leave it. Returns what was saved, null if nothing was,
// or false when it kept changing.
async function claim(env, path, change) {
  for (let go = 0; go < 8; go++) {
    if (go) await new Promise(r => setTimeout(r, Math.random() * 60 * go));
    const d = await getDoc(env, path), to = change(d); if (!to) return null;
    try { await patchDoc(env, path, to, d ? {updateTime: d._updateTime} : {exists: false}); return to; }
    catch (e) { if (!/FAILED_PRECONDITION|ALREADY_EXISTS|ABORTED|NOT_FOUND|Firestore 409/.test(e.message || '')) throw e; }
  }
  return false;
}
export async function limited(env, key, max, windowMs) {
  return !await claim(env, 'signinLimits/' + key, d => {
    const now = Date.now(), hits = (d?.hits || []).filter(t => now - t < windowMs);
    return hits.length >= max ? null : {hits: [...hits, now].slice(-Math.max(max, 20))};
  });
}
// The emails one signed-in person can have sent (confirmations, cancellations): plenty for changing a registration a few
// times, not enough to use up the day's emails. Without the service account, or if the count can't be read, it sends.
export async function mailLimited(env, uid, kind = 'm', max = 10) {
  try { return hasSA(env) && await limited(env, kind + await hash(String(uid)), max, 3600e3); } catch (e) { return false; }
}
export async function onSigninLink({request, env}) {
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const email = String(b?.email || '').trim(), site = new URL(request.url).origin;
  if (!okEmail(email)) return json({error: 'That doesn\u2019t look like an email address.'}, 400);
  if (!hasSA(env) || !env.RESEND_API_KEY || !env.MAIL_FROM) return json({fallback: true});
  const cont = typeof b.continueUrl === 'string' && b.continueUrl.startsWith(site) ? b.continueUrl : site + '/';
  try {
    if (await limited(env, 'e' + await hash(email.toLowerCase()), 1, 60e3)) return json({error: 'A link was just sent to that address. Give it a minute, and check Spam or Junk.'}, 429);
    // Everyone at a venue shares one connection, so this only stops floods.
    if (await limited(env, 'i' + await hash(request.headers.get('cf-connecting-ip') || 'x'), 60, 3600e3)) return json({error: 'Too many sign-in links from here. Try again in an hour, or use Continue with Google.'}, 429);
    const t = await gToken(env);
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/accounts:sendOobCode`, {method: 'POST', headers: {authorization: 'Bearer ' + t, 'content-type': 'application/json'},
      body: JSON.stringify({requestType: 'EMAIL_SIGNIN', email, continueUrl: cont, canHandleCodeInApp: true, returnOobLink: true})});
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.oobLink) return json({fallback: true, why: 'link ' + r.status});
    // The 6-digit code for the home-screen app (iPhone opens email links in Safari, not the app). Kept only as a hash.
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0'), key = 'c' + await hash(email.toLowerCase());
    await patchDoc(env, 'signinCodes/' + key, {h: await hash(email.toLowerCase() + ':' + code), exp: Date.now() + 10 * 60e3, tries: 0});
    const m = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'},
      body: JSON.stringify({from: env.MAIL_FROM, to: [email], subject: `Your Switchback sign-in code: ${code}`, html: signinEmail(j.oobLink, site, code), text: `Sign in to Switchback: ${j.oobLink}\n\nOr type this code in the app: ${code} (it works for 10 minutes).\n\nThe link works once and expires in about an hour.`})});
    if (!m.ok) return json({fallback: true, why: 'mail ' + m.status});
    return json({sent: true, code: true});
  } catch (e) { return json({fallback: true, why: String(e.message || e).slice(0, 80)}); }
}

// POST /api/signin-code {email, code}: checks the 6-digit code from the sign-in email and answers with a Firebase
// sign-in token for that email's account (the same account the link or Google would use; made if it's new).
// One use, 10 minutes, 5 wrong tries.
export async function onSigninCode({request, env}) {
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const email = String(b?.email || '').trim(), code = String(b?.code || '').replace(/\D/g, '');
  if (!okEmail(email) || code.length !== 6) return json({error: 'Enter the 6-digit code from the email.'}, 400);
  if (!hasSA(env)) return json({error: 'Sign-in codes aren\u2019t set up here. Use the link in the email.'}, 501);
  // The try is counted (or the code used up) in the same step that checks it.
  const key = 'c' + await hash(email.toLowerCase()), h = await hash(email.toLowerCase() + ':' + code); let no = '';
  const got = await claim(env, 'signinCodes/' + key, d => {
    no = !d || !d.h || Date.now() > (Number(d.exp) || 0) ? 'old' : (Number(d.tries) || 0) >= 5 ? 'many' : d.h !== h ? 'wrong' : '';
    return no === 'wrong' ? {tries: (Number(d.tries) || 0) + 1} : no ? null : {h: '', exp: 0, tries: 0};
  });
  if (no === 'old') return json({error: 'That code has expired. Send a new link and use the new code.'}, 400);
  if (no === 'many') return json({error: 'Too many wrong tries. Send a new link and use the new code.'}, 429);
  if (got === false) return json({error: 'Couldn\u2019t check that code just now. Try again.'}, 503);
  if (no) return json({error: 'That code doesn\u2019t match. Check the latest email and try again.'}, 400);
  const t = await gToken(env), api = `https://identitytoolkit.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/accounts`;
  const H = {authorization: 'Bearer ' + t, 'content-type': 'application/json'};
  let u = (await (await fetch(api + ':lookup', {method: 'POST', headers: H, body: JSON.stringify({email: [email.toLowerCase()]})})).json()).users?.[0];
  if (!u) { const r = await fetch(api, {method: 'POST', headers: H, body: JSON.stringify({email: email.toLowerCase(), emailVerified: true})}); const j = await r.json(); if (!r.ok || !j.localId) return json({error: 'Couldn\u2019t set up the account. Use the link in the email.'}, 502); u = {localId: j.localId, emailVerified: true}; }
  else if (!u.emailVerified) await fetch(api + ':update', {method: 'POST', headers: H, body: JSON.stringify({localId: u.localId, emailVerified: true})});
  return json({token: await customToken(env, u.localId)});
}
