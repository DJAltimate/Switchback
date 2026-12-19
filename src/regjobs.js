// Registration timing jobs, run every 10 minutes by the cron (wrangler.jsonc "triggers").
//  - Older events (no regMode) still using the Registration open switch are switched off once their contest days end.
//  - When an event's scheduled opening time arrives, drivers from the competition's recent past events are told:
//    one email each (Resend batch) and a phone alert on devices where they turned alerts on.
// A cron run may only make a limited number of outside requests, so the announcement is sent in parts and its
// progress kept in contests/{id}/private/announce; the next run carries on. When everyone has been told, the
// event gets regAnnounced = regFrom (moving the opening time later announces again).
import {getDoc, listDocs, patchDoc, organizerEmails} from './gfs.js';
import {sendOne} from './push.js';
import {regState, eventStart, fmtDays, fmtWhen, closeShown} from '../public/lib/regwindow.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const PAST_EVENTS = 5;          // how many earlier events of the competition to draw drivers from
const LATE = 3 * 864e5;         // an opening more than 3 days ago is not announced (for example, the job was off)

export function announceEmail(c, person, site, compName = '') {
  const s = regState(c), first = esc(String(person.name || '').split(' ')[0] || 'there'), link = `${site}/#/c/${c.id}/register`;
  return `<div style="font-family:system-ui,sans-serif;max-width:600px">
  <h2>Registration is open: ${esc(c.name)}</h2>
  <p>Hi ${first}, registration just opened for <b>${esc(c.name)}</b>${compName ? `, the next ${esc(compName)} event` : ''}.</p>
  <p><b>When:</b> ${esc(fmtDays(c) || 'see the event page')}${c.location ? `<br><b>Where:</b> ${esc(c.location)}` : ''}${s.until ? `<br><b>Register by:</b> ${esc(fmtWhen(closeShown(s.until, s.tz), s.tz))}` : ''}</p>
  ${(c.classes || []).some(k => Number(k.limit)) ? '<p>Some classes have limited spots, so register early.</p>' : ''}
  <p><a href="${link}" style="display:inline-block;background:#c4501b;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Register now</a></p>
  <p style="color:#666;font-size:12px">You’re getting this because you entered an earlier ${esc(compName || 'Switchback')} event. To stop these emails, untick “Tell me when registration opens” in My garage: ${site}/#/me</p></div>`;
}

export async function regTick(env, now = Date.now(), budget = {left: 42}) {
  const site = env.SITE_URL || 'https://events.minirockrumble.com', out = {closed: [], announced: []};
  const use = n => { budget.left -= n; return budget.left >= 0; };
  use(2); const cs = await listDocs(env, 'contests');   // the sign-in token and the list
  // Older events: their switch goes off after the contest days.
  for (const c of cs) if (!c.regMode && c.regOpen && regState(c, now).why === 'ended' && use(1)) { await patchDoc(env, `contests/${c.id}`, {regOpen: false}); out.closed.push(c.id); }
  const due = cs.filter(c => c.regMode && c.published && c.compId && Number(c.regFrom) && now >= c.regFrom && now - c.regFrom < LATE
    && Number(c.regAnnounced || 0) !== Number(c.regFrom) && regState(c, now).open);
  for (const c of due) { if (budget.left < 10) break; out.announced.push({id: c.id, ...await announce(env, c, cs, site, now, use, budget)}); }
  return out;
}

async function announce(env, c, cs, site, now, use, budget) {
  const progPath = `contests/${c.id}/private/announce`;
  use(1); let prog = await getDoc(env, progPath);
  if (!prog || Number(prog.from) !== Number(c.regFrom)) prog = {from: c.regFrom, emailed: [], pushed: [], done: false};
  const start = eventStart(c), comps = await (async () => { try { use(1); return await getDoc(env, `competitions/${c.compId}`); } catch (e) { return null; } })();
  const past = cs.filter(x => x.compId === c.compId && x.id !== c.id && (!start || (eventStart(x) || '') <= start)).sort((a, b) => (eventStart(b) || '').localeCompare(eventStart(a) || '')).slice(0, PAST_EVENTS);
  use(2); const [profiles, current] = await Promise.all([listDocs(env, 'profiles'), listDocs(env, `contests/${c.id}/entries`)]);
  const optOut = new Set(profiles.filter(p => p.notifyReg === false).map(p => p.id)), already = new Set(current.filter(e => !e.withdrawn).map(e => e.id));
  const people = {}, subs = {};
  for (const x of past) {
    use(2); const [es, ps] = await Promise.all([listDocs(env, `contests/${x.id}/entries`), listDocs(env, `contests/${x.id}/push`).catch(() => [])]);
    es.forEach(e => { if (e.email && !people[e.id]) people[e.id] = {email: e.email, name: e.name}; });
    ps.forEach(p => Object.values(p.subs || {}).forEach(s => { if (s?.endpoint && s.keys?.p256dh && s.keys?.auth && /^https:\/\//.test(s.endpoint)) { const l = subs[p.id] = subs[p.id] || []; if (!l.some(y => y.endpoint === s.endpoint)) l.push(s); } }));
  }
  const who = Object.keys(people).filter(u => !optOut.has(u) && !already.has(u));
  // Email: one batch of up to 100 per run.
  const mailOn = !!(env.RESEND_API_KEY && env.MAIL_FROM);
  let emailed = 0;
  const toMail = who.filter(u => !prog.emailed.includes(u)).slice(0, 100);
  if (toMail.length && mailOn && use(1)) {
    const msgs = toMail.map(u => ({from: env.MAIL_FROM, to: [people[u].email], subject: `Registration is open: ${c.name}`, html: announceEmail(c, people[u], site, comps?.name || '')}));
    const r = await fetch('https://api.resend.com/emails/batch', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'}, body: JSON.stringify(msgs)});
    if (r.ok) { prog.emailed.push(...toMail); emailed = toMail.length; }
  } else if (!mailOn) prog.emailed = [...new Set([...prog.emailed, ...who])];   // email not set up: nothing to wait for
  // Phone alerts: as many people as this run's budget allows (each device is one request).
  let pushed = 0;
  const pushOn = !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
  for (const u of who) {
    if (prog.pushed.includes(u)) continue;
    const list = (subs[u] || []).slice(0, 5);
    if (pushOn && list.length) {
      if (budget.left - list.length < 3) break;   // keep room to save progress
      use(list.length);
      for (const s of list) { try { const st = await sendOne(env, s, {title: `Registration is open: ${String(c.name).slice(0, 60)}`, body: `${fmtDays(c) || ''}${c.location ? ' · ' + c.location : ''}. Tap to register.`.slice(0, 200), tag: 'reg-' + c.id, url: `${site}/#/c/${c.id}/register`}); if (st >= 200 && st < 300) pushed++; } catch (e) {} }
    }
    prog.pushed.push(u);
  }
  prog.done = who.every(u => prog.emailed.includes(u) && prog.pushed.includes(u));
  use(1); await patchDoc(env, progPath, {from: prog.from, emailed: prog.emailed, pushed: prog.pushed, done: prog.done, at: now});
  if (prog.done) {
    use(1); await patchDoc(env, `contests/${c.id}`, {regAnnounced: c.regFrom});
    const to = use(1) ? (await organizerEmails(env, c.compId).catch(() => [])).slice(0, 5) : [];
    if (to.length && mailOn && use(1)) await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'},
      body: JSON.stringify({from: env.MAIL_FROM, to, subject: `Registration opened: ${c.name}`, html: `<div style="font-family:system-ui,sans-serif"><p>Registration for <b>${esc(c.name)}</b> opened, and ${prog.emailed.length} past driver${prog.emailed.length === 1 ? ' was' : 's were'} told by email${pushOn ? ` (phone alerts went to those with alerts on)` : ''}.</p></div>`})}).catch(() => {});
  }
  return {people: who.length, emailed, pushed, done: prog.done};
}
