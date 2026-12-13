// Made-by reminders for sponsors (prizes phase 2). Runs once a day (cron "0 14 * * *", about 8 am Central).
// For each prize that still needs making, its sponsor's Sponsor-access emails get one reminder email per event at
// 14, 7 and 1 days before the made-by date (each sent once: make.reminded[14|7|1]). On the 1-day mark the event's
// moderators also get the list of everything not yet made. Prizes marked made or delivered get no reminders.
import {listDocs, getDoc, patchDoc} from './gfs.js';
import {tzOf, fmtDays} from '../public/lib/regwindow.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const MARKS = [14, 7, 1];
const ord = n => ['', '1st', '2nd', '3rd'][n] || n + 'th';
export const localDate = (ms, tz) => new Intl.DateTimeFormat('en-CA', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(ms));
export const daysUntil = (by, today) => Math.round((Date.parse(by + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 864e5);

export function reminderEmail(sponsorName, c, items, days, site) {
  const when = days === 1 ? 'tomorrow' : `in ${days} days`;
  return `<div style="font-family:system-ui,sans-serif;max-width:600px"><h2>Prizes due ${when}: ${esc(c.name)}</h2>
  <p>Hi ${esc(sponsorName)} team, a reminder about the prizes you're providing for <b>${esc(c.name)}</b> (${esc(fmtDays(c) || '')}):</p>
  <ul>${items.map(p => `<li><b>${esc(p.title)}</b> — ${esc(p.where)}, made by ${esc(p.make.by)}</li>`).join('')}</ul>
  <p><a href="${site}/#/sponsor" style="display:inline-block;background:#c4501b;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Open My sponsor work</a></p>
  <p style="color:#666;font-size:12px">Mark each prize made, then delivered, on that page and these reminders stop. Thank you for supporting the event!</p></div>`;
}

export async function sponsorTick(env, now = Date.now()) {
  const site = env.SITE_URL || 'https://events.minirockrumble.com', mailOn = !!(env.RESEND_API_KEY && env.MAIL_FROM), out = {sent: 0, organizer: 0};
  const cs = (await listDocs(env, 'contests')).filter(c => c.compId);
  let access = null, comps = {}, sponsors = {};
  for (const c of cs) {
    const tz = tzOf(c), today = localDate(now, tz);
    if (c.end && c.end < today) continue;                       // event over
    if (c.start && daysUntil(c.start, today) > 30) continue;    // too far off to have anything due
    const prizes = await listDocs(env, `contests/${c.id}/prizes`).catch(() => []);
    const due = prizes.filter(p => p.make?.needed && p.make.by && !['made', 'delivered'].includes(p.make.status || 'todo'))
      .map(p => ({...p, days: daysUntil(p.make.by, today), where: p.award?.type === 'place' ? `${(c.classes || []).find(k => k.id === p.award.classId)?.name || 'Class'}, ${ord(p.award.place)}` : (p.award?.title || 'Special award')}));
    const hits = due.filter(p => MARKS.includes(p.days) && !p.make.reminded?.[p.days]);
    if (!hits.length) continue;
    access = access || await listDocs(env, 'sponsorAccess').catch(() => []);
    sponsors[c.compId] = sponsors[c.compId] || await listDocs(env, `competitions/${c.compId}/sponsors`).catch(() => []);
    const bySponsor = new Map(); hits.forEach(p => { if (p.sponsorId) bySponsor.set(p.sponsorId + '|' + p.days, [...(bySponsor.get(p.sponsorId + '|' + p.days) || []), p]); });
    const msgs = [];
    for (const [key, items] of bySponsor) {
      const [sid, d] = key.split('|'), to = access.filter(a => a.compId === c.compId && a.sid === sid).map(a => a.email).slice(0, 10);
      const sp = sponsors[c.compId].find(s => s.id === sid);
      if (to.length) msgs.push({from: env.MAIL_FROM, to, subject: `Prizes due ${Number(d) === 1 ? 'tomorrow' : `in ${d} days`}: ${c.name}`, html: reminderEmail(sp?.name || 'sponsor', c, items, Number(d), site)});
    }
    // Day before: the organizer gets everything still not made for this event, whoever it's from.
    if (hits.some(p => p.days === 1)) {
      comps[c.compId] = comps[c.compId] || await getDoc(env, `competitions/${c.compId}`).catch(() => null);
      const mods = (comps[c.compId]?.modEmails || []).slice(0, 5), open = due.filter(p => p.days <= 1);
      if (mods.length && open.length) { msgs.push({from: env.MAIL_FROM, to: mods, subject: `Prizes not made yet: ${c.name}`, html: `<div style="font-family:system-ui,sans-serif"><p>These prizes for <b>${esc(c.name)}</b> are due by tomorrow and aren't marked made yet:</p><ul>${open.map(p => `<li><b>${esc(p.title)}</b> — ${esc(p.where)}${p.sponsor ? ` (from ${esc(p.sponsor)})` : ''}, made by ${esc(p.make.by)}</li>`).join('')}</ul><p><a href="${site}/#/c/${c.id}/prizes">Open Prizes</a></p></div>`}); out.organizer++; }
    }
    if (msgs.length && mailOn) {
      const r = await fetch('https://api.resend.com/emails/batch', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'}, body: JSON.stringify(msgs.slice(0, 100))});
      if (!r.ok) continue;   // try again tomorrow's run is too late for 1-day reminders, but never double-send
      out.sent += msgs.length;
    }
    for (const p of hits) await patchDoc(env, `contests/${c.id}/prizes/${p.id}`, {make: {...p.make, reminded: {...(p.make.reminded || {}), [p.days]: now}}});
  }
  return out;
}
