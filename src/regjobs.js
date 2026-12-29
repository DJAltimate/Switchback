// Registration timing jobs, run every 10 minutes by the cron (wrangler.jsonc "triggers").
//  - Older events (no regMode) still using the Registration open switch are switched off once their contest days end.
//  - The day before an event's scheduled opening time ("opens tomorrow at 2 PM"), drivers from the competition's recent past events are told:
//    one email each (Resend batch; one email for all events of the competition that open together) and a phone alert on devices where they turned alerts on.
// A cron run may only make a limited number of outside requests, so the announcement is sent in parts and its
// progress kept in contests/{id}/private/announce; the next run carries on. When everyone has been told, the
// event gets regAnnounced = regFrom, so nothing more is sent at the opening itself (moving the opening time announces
// again). An event published or scheduled less than a day ahead is announced on the next run, worded for that moment.
import {getDoc, listDocs, patchDoc, organizerEmails} from './gfs.js';
import {listEntries} from './contacts.js';
import {sendOne} from './push.js';
import {regState, eventStart, fmtDays, fmtWhen, closeShown, nextDay} from '../public/lib/regwindow.js';
import {liveOnly} from '../public/lib/practice.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const PAST_EVENTS = 5;          // how many earlier events of the competition to draw drivers from
const AHEAD = 864e5;            // announced this long before the opening
const LATE = 3 * 864e5;         // an opening more than 3 days ago is not announced (for example, the job was off)

// How the opening reads at this moment: "is open", or "opens tomorrow at 2 PM CST" in the event's own time zone.
export function opensText(c, now) {
  const {from, tz} = regState(c, now); if (!from || now >= from) return 'is open';
  const day = ms => new Intl.DateTimeFormat('en-CA', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(ms));
  const d = day(from), today = day(now), at = new Intl.DateTimeFormat('en-US', {timeZone: tz, hour: 'numeric', minute: '2-digit', timeZoneName: 'short'}).format(new Date(from)).replace(':00', '');
  return `opens ${d === today ? 'today' : d === nextDay(today) ? 'tomorrow' : new Intl.DateTimeFormat('en-US', {timeZone: tz, weekday: 'long'}).format(new Date(from))} at ${at}`;
}

// list = the events being announced (usually one; events of a competition that open at the same moment share one email).
export function announceEmail(list, person, site, compName = '', now = Date.now()) {
  const first = esc(String(person.name || '').split(' ')[0] || 'there'), one = list.length === 1, opens = opensText(list[0], now), open = opens === 'is open';
  return `<div style="font-family:system-ui,sans-serif;max-width:600px">
  <h2>Registration ${opens}${one ? `: ${esc(list[0].name)}` : ''}</h2>
  <p>Hi ${first}, registration ${open ? 'is open' : `<b>${opens}</b>`} for ${one ? `<b>${esc(list[0].name)}</b>${compName ? `, the next ${esc(compName)} event` : ''}` : `${list.length} ${esc(compName || 'upcoming')} events`}.</p>
  ${list.map(c => { const s = regState(c); return `${one ? '' : `<h3 style="margin-bottom:0">${esc(c.name)}</h3>`}<p><b>When:</b> ${esc(fmtDays(c) || 'see the event page')}${c.location ? `<br><b>Where:</b> ${esc(c.location)}` : ''}${s.until ? `<br><b>Register by:</b> ${esc(fmtWhen(closeShown(s.until, s.tz), s.tz))}` : ''}</p>
  <p><a href="${site}/#/c/${c.id}${open ? '/register' : ''}" style="display:inline-block;background:#c4501b;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${open ? 'Register now' : 'See the event'}</a></p>`; }).join('')}
  ${list.some(c => (c.classes || []).some(k => Number(k.limit))) ? '<p>Some classes have limited spots, so register early.</p>' : ''}
  <p style="color:#666;font-size:12px">You’re getting this because you entered an earlier ${esc(compName || 'Switchback')} event. To stop these emails, untick “Tell me when registration opens” in My garage: ${site}/#/me</p></div>`;
}

export async function regTick(env, now = Date.now(), budget = {left: 42}) {
  const site = env.SITE_URL || 'https://events.minirockrumble.com', out = {closed: [], announced: []};
  const use = n => { budget.left -= n; return budget.left >= 0; };
  use(2); const all = await listDocs(env, 'contests'), cs = liveOnly(all); Object.assign(budget, {cs, all});   // the sign-in token and the list (the jobs after this one reuse it); practice events are announced to nobody
  // Older events: their switch goes off after the contest days.
  for (const c of cs) if (!c.regMode && c.regOpen && regState(c, now).why === 'ended' && use(1)) { await patchDoc(env, `contests/${c.id}`, {regOpen: false}); out.closed.push(c.id); }
  const due = cs.filter(c => c.regMode && c.published && c.compId && Number(c.regFrom) && now >= c.regFrom - AHEAD && now - c.regFrom < LATE
    && Number(c.regAnnounced || 0) !== Number(c.regFrom) && (now >= c.regFrom ? regState(c, now).open : regState(c, now).why === 'before'));
  // Events of one competition that open at the same moment are announced together, first event first.
  const groups = new Map(); due.sort((a, b) => (eventStart(a) || '').localeCompare(eventStart(b) || '')).forEach(c => { const k = c.compId + '~' + c.regFrom; groups.set(k, [...(groups.get(k) || []), c]); });
  for (const g of groups.values()) { if (budget.left < 15 + g.length) break; const r = await announce(env, g, cs, site, now, use, budget); g.forEach(c => out.announced.push({id: c.id, ...r})); }
  return out;
}

async function announce(env, group, cs, site, now, use, budget) {
  const c = group[0], names = group.map(x => x.name).join(' and '), opens = opensText(c, now), open = opens === 'is open', ids = new Set(group.map(x => x.id));
  const progPath = `contests/${c.id}/private/announce`;
  use(1); let prog = await getDoc(env, progPath);
  if (!prog || Number(prog.from) !== Number(c.regFrom)) prog = {from: c.regFrom, emailed: [], pushed: [], done: false};
  const start = eventStart(c), comps = await (async () => { try { use(1); return await getDoc(env, `competitions/${c.compId}`); } catch (e) { return null; } })();
  // Upcoming events nobody can have entered yet (drafts, not open yet) don't use up one of the PAST_EVENTS places.
  const past = cs.filter(x => x.compId === c.compId && !ids.has(x.id) && !['draft', 'before'].includes(regState(x, now).why) && (!start || (eventStart(x) || '') <= start)).sort((a, b) => (eventStart(b) || '').localeCompare(eventStart(a) || '')).slice(0, PAST_EVENTS);
  use(1 + group.length); const [profiles, ...current] = await Promise.all([listDocs(env, 'profiles'), ...group.map(x => listDocs(env, `contests/${x.id}/entries`))]);
  const optOut = new Set(profiles.filter(p => p.notifyReg === false).map(p => p.id)), in1 = current.map(l => new Set(l.filter(e => !e.withdrawn).map(e => e.id)));
  const people = {}, subs = {};
  for (const x of past) {
    use(3); const [es, ps] = await Promise.all([listEntries(env, x.id), listDocs(env, `contests/${x.id}/push`).catch(() => [])]);
    es.forEach(e => { if (e.email && !people[e.id]) people[e.id] = {email: e.email, name: e.name}; });
    ps.forEach(p => Object.values(p.subs || {}).forEach(s => { if (s?.endpoint && s.keys?.p256dh && s.keys?.auth && /^https:\/\//.test(s.endpoint)) { const l = subs[p.id] = subs[p.id] || []; if (!l.some(y => y.endpoint === s.endpoint)) l.push(s); } }));
  }
  const who = Object.keys(people).filter(u => !optOut.has(u) && !in1.every(s => s.has(u)));   // already in all of them: nothing to tell
  // Email: one batch of up to 100 per run.
  const mailOn = !!(env.RESEND_API_KEY && env.MAIL_FROM);
  let emailed = 0;
  const toMail = who.filter(u => !prog.emailed.includes(u)).slice(0, 100);
  if (toMail.length && mailOn && use(1)) {
    const msgs = toMail.map(u => ({from: env.MAIL_FROM, to: [people[u].email], subject: `Registration ${opens}: ${names}`.slice(0, 200), html: announceEmail(group.filter((x, i) => !in1[i].has(u)), people[u], site, comps?.name || '', now)}));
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
      for (const s of list) { try { const st = await sendOne(env, s, {title: group.length > 1 ? `Registration ${opens} for ${group.length} events` : `Registration ${opens}: ${String(c.name).slice(0, 60)}`, body: group.length > 1 ? `${names}. Tap ${open ? 'to register' : 'for details'}.`.slice(0, 200) : `${fmtDays(c) || ''}${c.location ? ' · ' + c.location : ''}. Tap ${open ? 'to register' : 'for details'}.`.slice(0, 200), tag: 'reg-' + c.id, url: group.length > 1 ? `${site}/#/k/${c.compId}` : `${site}/#/c/${c.id}${open ? '/register' : ''}`}); if (st >= 200 && st < 300) pushed++; } catch (e) {} }
    }
    prog.pushed.push(u);
  }
  prog.done = who.every(u => prog.emailed.includes(u) && prog.pushed.includes(u));
  use(1); await patchDoc(env, progPath, {from: prog.from, emailed: prog.emailed, pushed: prog.pushed, done: prog.done, at: now});
  if (prog.done) {
    use(group.length); for (const x of group) await patchDoc(env, `contests/${x.id}`, {regAnnounced: x.regFrom});
    const to = use(1) ? (await organizerEmails(env, c.compId).catch(() => [])).slice(0, 5) : [];
    if (to.length && mailOn && use(1)) await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'},
      body: JSON.stringify({from: env.MAIL_FROM, to, subject: `Registration announced: ${names}`.slice(0, 200), html: `<div style="font-family:system-ui,sans-serif"><p>Registration for <b>${esc(names)}</b> ${opens}, and ${prog.emailed.length} past driver${prog.emailed.length === 1 ? ' was' : 's were'} told by email${pushOn ? ` (phone alerts went to those with alerts on)` : ''}.</p></div>`})}).catch(() => {});
  }
  return {people: who.length, emailed, pushed, done: prog.done};
}
