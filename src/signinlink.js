// POST /api/signin-link {email, continueUrl}: sends the email sign-in link from our own address through Resend,
// instead of Firebase's noreply@…firebaseapp.com, which iCloud, Gmail and Outlook often file as junk or hold up.
// Firebase still makes the link (Identity Toolkit, returnOobLink), so signing in works exactly as before.
// Needs the service account to have the "Firebase Authentication Admin" role. If anything here can't send
// (no role yet, email limit reached), the answer is {fallback: true} and the page asks Firebase to send it instead.
// Limits: one link per address a minute, 8 an hour from one connection (sign-in links can't be used to spam people).
import {gToken, getDoc, patchDoc, hasSA} from './gfs.js';
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
export const okEmail = e => typeof e === 'string' && e.length <= 254 && /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(e);

export function signinEmail(link, site) {
  return `<div style="font-family:system-ui,sans-serif;max-width:560px">
  <h2>Sign in to Switchback</h2>
  <p>Tap the button to finish signing in. The link works once and expires in about an hour.</p>
  <p><a href="${esc(link)}" style="display:inline-block;background:#c4501b;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:700">Sign in</a></p>
  <p style="color:#666;font-size:13px">On a phone, open it in the same browser you asked for the link from. If it asks, type your email again.</p>
  <p style="color:#666;font-size:12px">Didn't ask to sign in? Ignore this email; nothing happens without the link.<br>${esc(site.replace(/^https?:\/\//, ''))}</p></div>`;
}
async function limited(env, key, max, windowMs) {
  const path = 'signinLimits/' + key, d = await getDoc(env, path), now = Date.now();
  const hits = (d?.hits || []).filter(t => now - t < windowMs);
  if (hits.length >= max) return true;
  await patchDoc(env, path, {hits: [...hits, now].slice(-20)});
  return false;
}
export async function onSigninLink({request, env}) {
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const email = String(b?.email || '').trim(), site = new URL(request.url).origin;
  if (!okEmail(email)) return json({error: 'That doesn\u2019t look like an email address.'}, 400);
  if (!hasSA(env) || !env.RESEND_API_KEY || !env.MAIL_FROM) return json({fallback: true});
  const cont = typeof b.continueUrl === 'string' && b.continueUrl.startsWith(site) ? b.continueUrl : site + '/';
  try {
    if (await limited(env, 'e' + await hash(email.toLowerCase()), 1, 60e3)) return json({error: 'A link was just sent to that address. Give it a minute, and check Spam or Junk.'}, 429);
    if (await limited(env, 'i' + await hash(request.headers.get('cf-connecting-ip') || 'x'), 8, 3600e3)) return json({error: 'Too many sign-in links from here. Try again in an hour, or use Continue with Google.'}, 429);
    const t = await gToken(env);
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/accounts:sendOobCode`, {method: 'POST', headers: {authorization: 'Bearer ' + t, 'content-type': 'application/json'},
      body: JSON.stringify({requestType: 'EMAIL_SIGNIN', email, continueUrl: cont, canHandleCodeInApp: true, returnOobLink: true})});
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.oobLink) return json({fallback: true, why: 'link ' + r.status});
    const m = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'},
      body: JSON.stringify({from: env.MAIL_FROM, to: [email], subject: 'Your Switchback sign-in link', html: signinEmail(j.oobLink, site), text: `Sign in to Switchback: ${j.oobLink}\n\nThe link works once and expires in about an hour.`})});
    if (!m.ok) return json({fallback: true, why: 'mail ' + m.status});
    return json({sent: true});
  } catch (e) { return json({fallback: true, why: String(e.message || e).slice(0, 80)}); }
}
