// POST /api/bug: optional email to the organizer when a bug report is filed.
// Set BUG_EMAIL (who gets the email) plus the existing RESEND_API_KEY and MAIL_FROM. Without BUG_EMAIL this does nothing.
import {hasSA} from './gfs.js';
import {limited, hash} from './signinlink.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function onBugPost({request, env}) {
  const out = (sent, reason) => new Response(JSON.stringify({sent, reason}), {headers: {'content-type': 'application/json'}});
  const ok = () => out(false, 'ignored');
  const miss = ['BUG_EMAIL', 'RESEND_API_KEY', 'MAIL_FROM'].filter(k => !env[k]);
  if (miss.length) return out(false, 'Not set in Cloudflare: ' + miss.join(', ') + ' (after adding variables, redeploy the Worker).');
  let b; try { b = await request.json(); } catch (e) { return ok(); }
  const msg = String(b.msg || '').slice(0, 2000); if (msg.length < 5) return ok();
  const sev = ['minor', 'broken', 'blocking'].includes(b.severity) ? b.severity : 'broken', c = b.ctx && typeof b.ctx === 'object' ? b.ctx : {};
  // The report itself is already saved. This only keeps a flood of them from using up the day's emails.
  try { if (hasSA(env) && await limited(env, 'b' + await hash(request.headers.get('cf-connecting-ip') || 'x'), 20, 3600e3)) return out(false, 'Too many reports by email in the last hour'); } catch (e) {}
  const html = `<p><b>${esc(sev)}</b> bug report</p><p style="white-space:pre-wrap">${esc(msg)}</p>${b.expected ? `<p><b>Expected:</b> ${esc(String(b.expected).slice(0, 1000))}</p>` : ''}
    <p>From: ${esc(String(b.email || '').slice(0, 120)) || 'anonymous'}<br>Page: ${esc(String(c.page || '').slice(0, 200))}<br>Role: ${esc(c.role)} · Theme: ${esc(c.theme)} · Screen: ${esc(c.viewport)}<br>Device: ${esc(String(c.ua || '').slice(0, 200))}<br>Recent errors: ${esc(String(c.errors || 'none').slice(0, 1500))}<br>Build: ${esc(String(b.build || c.build || '').slice(0, 40))}${b.shot ? ' · Screenshot attached (see the Bugs inbox)' : String(c.shot || '').startsWith('failed') ? ' · Screenshot ' + esc(String(c.shot).slice(0, 140)) : ''}</p>`
    + (b.state ? `<p><b>App state</b></p><pre style="font-size:12px;white-space:pre-wrap">${esc(String(b.state).slice(0, 4000))}</pre>` : '')
    + (b.log ? `<p><b>Last actions</b></p><pre style="font-size:12px;white-space:pre-wrap">${esc(String(b.log).slice(-3000))}</pre>` : '');
  try {
    const r = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'},
      body: JSON.stringify({from: env.MAIL_FROM, to: [env.BUG_EMAIL], subject: `[Switchback ${sev}] ${msg.replace(/\s+/g, ' ').slice(0, 60)}`, html, reply_to: /^[^@\s]+@[^@\s]+$/.test(b.email || '') ? b.email : undefined})});
    if (!r.ok) return out(false, 'Resend refused it (' + r.status + '): ' + (await r.text()).slice(0, 300));
    return out(true, 'Sent to ' + env.BUG_EMAIL);
  } catch (e) { return out(false, 'Could not reach Resend: ' + e.message); }
}
