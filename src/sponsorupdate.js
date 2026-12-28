// Sponsor checklist updates reach the organizers.
//  POST /api/sponsor-update {idToken, items: [{cid, pid}]}: called by My sponsor work right after a sponsor changes the
//   status of one or more prizes. Checks each prize was just changed by this sponsor (make.who and make.at), sends the
//   event's organizers ONE phone alert for the batch, and adds the changes to today's digest.
//  digestTick (cron "0 4 * * *", about 10 PM Central): one email per competition to its moderators listing everything
//   sponsors changed that day, with courier and tracking for shipped prizes. Nothing changed, no email.
// sponsorDigest/{yyyy-mm-dd} = {entries: [...], sent}: written only by the server (no client rules match it).
import {getDoc, listDocs, patchDoc, organizerEmails} from './gfs.js';
import {sendOne} from './push.js';
import {localDate} from './sponsorjobs.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
const TZ = 'America/Chicago';
export const STATUS = {todo: 'Not started', progress: 'In progress', made: 'Complete', delivered: 'Delivered'};
const HOW = {handoff: 'handed off to the organizer', hq: 'dropped off at event headquarters', shipped: 'shipped'};
const COURIER = {ups: 'UPS', usps: 'USPS', fedex: 'FedEx', dhl: 'DHL', other: 'Other'};
const ord = n => ['', '1st', '2nd', '3rd'][n] || n + 'th';
export function trackUrl(courier, n) {
  const t = encodeURIComponent(String(n || '').replace(/\s+/g, '')); if (!t) return '';
  return {ups: `https://www.ups.com/track?tracknum=${t}`, usps: `https://tools.usps.com/go/TrackConfirmAction?tLabels=${t}`, fedex: `https://www.fedex.com/fedextrack/?trknbr=${t}`, dhl: `https://www.dhl.com/us-en/home/tracking/tracking-express.html?submit=1&tracking-id=${t}`}[courier] || '';
}
const where = (c, p) => p.award?.type === 'place' ? `${(c.classes || []).find(k => k.id === p.award.classId)?.name || 'Class'} ${ord(p.award.place)}` : p.award?.type === 'bis' ? `Best in Show ${p.award.scale}` : (p.award?.title || 'Special award');

async function who(env, idToken) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${env.FIREBASE_API_KEY}`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({idToken})});
  return r.ok ? (await r.json()).users?.[0] || null : null;
}
// The alert text for one batch from one sponsor at one event.
export function alertText(sponsor, list) {
  const st = list[0].status, same = list.every(x => x.status === st);
  if (list.length === 1) { const x = list[0];
    return `${x.title}: ${STATUS[x.status]}${x.status === 'delivered' && x.how ? ` (${HOW[x.how]}${x.how === 'shipped' && x.tracking ? `, ${COURIER[x.courier] || ''} ${x.tracking}`.trimEnd() : ''})` : ''}`; }
  return same ? `${list.length} prizes: ${STATUS[st]}${st === 'delivered' && list[0].how ? ` (${HOW[list[0].how]})` : ''}` : `${list.length} prizes updated`;
}

export async function onSponsorUpdate({request, env}) {
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const items = Array.isArray(b?.items) ? b.items.filter(x => /^[\w-]{1,80}$/.test(x?.cid || '') && /^[\w-]{1,120}$/.test(x?.pid || '')).slice(0, 40) : [];
  if (!b?.idToken || !items.length) return json({error: 'bad request'}, 400);
  const u = await who(env, b.idToken); if (!u?.email) return json({error: 'not signed in'}, 401);
  const email = u.email.toLowerCase(), now = Date.now(), byCid = {};
  for (const it of items) {
    const p = await getDoc(env, `contests/${it.cid}/prizes/${it.pid}`);
    if (!p?.make || !(p.make.whoUid ? p.make.whoUid === u.localId : String(p.make.who || '').toLowerCase() === email) || now - (Number(p.make.at) || 0) > 15 * 60e3) continue;
    const d = p.make.status === 'delivered' ? await getDoc(env, `contests/${it.cid}/prizeDelivery/${it.pid}`) : null;
    (byCid[it.cid] = byCid[it.cid] || []).push({pid: it.pid, p, title: p.title, sponsor: p.sponsor || '', status: p.make.status || 'todo', how: p.make.how || d?.how || '', courier: d?.courier || '', tracking: d?.tracking || '', who: d?.who || '', note: d?.note || ''});
  }
  let alerts = 0; const entries = [];
  for (const [cid, list] of Object.entries(byCid)) {
    const c = await getDoc(env, 'contests/' + cid); if (!c) continue;
    const mods = c.compId ? await organizerEmails(env, c.compId).catch(() => []) : [];
    list.forEach(x => entries.push({cid, compId: c.compId || '', event: c.name || '', title: x.title, where: where(c, x.p), sponsor: x.sponsor, status: x.status, how: x.how, courier: x.courier, tracking: x.tracking, who: x.who, note: x.note, by: email, at: now}));
    if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !mods.length) continue;
    const subs = (await listDocs(env, `contests/${cid}/push`)).filter(d => mods.includes(String(d.email || '').toLowerCase()));
    const msg = {title: `${list[0].sponsor || 'Sponsor'}: ${c.name}`.slice(0, 80), body: alertText(list[0].sponsor, list).slice(0, 200), tag: 'sp-' + cid, url: `${new URL(request.url).origin}/#/c/${cid}/prizes`};
    for (const d of subs) for (const s of Object.values(d.subs || {}).filter(s => s?.endpoint && s.keys?.p256dh).slice(0, 5)) { try { const st = await sendOne(env, s, msg); if (st < 300) alerts++; } catch (e) {} }
  }
  if (entries.length) await addDigest(env, localDate(now, TZ), entries);
  return json({ok: true, alerts, logged: entries.length});
}
async function addDigest(env, day, entries) {
  for (let i = 0; i < 3; i++) {
    const d = await getDoc(env, 'sponsorDigest/' + day);
    try { await patchDoc(env, 'sponsorDigest/' + day, {entries: [...(d?.entries || []), ...entries].slice(-400), sent: d?.sent || false}, d ? {updateTime: d._updateTime} : {}); return; } catch (e) { /* someone else wrote first: read again */ }
  }
}
// The end-of-day email for one competition: the latest status of each prize changed today, by event.
export function digestEmail(compName, list, site) {
  const last = new Map(); list.forEach(x => last.set(x.cid + '|' + x.where + '|' + x.title, x));
  const byEvent = new Map(); [...last.values()].forEach(x => byEvent.set(x.event, [...(byEvent.get(x.event) || []), x]));
  const line = x => { const u = trackUrl(x.courier, x.tracking);
    return `<li><b>${esc(x.title)}</b> <span style="color:#666">(${esc(x.where)}${x.sponsor ? ', ' + esc(x.sponsor) : ''})</span>: ${esc(STATUS[x.status] || x.status)}${x.status === 'delivered' && x.how ? `, ${esc(HOW[x.how] || x.how)}` : ''}${x.how === 'shipped' && x.tracking ? ` via ${esc(COURIER[x.courier] || 'courier')} ${u ? `<a href="${u}">${esc(x.tracking)}</a>` : esc(x.tracking)}` : ''}${x.who ? ` (${esc(x.who)})` : ''}${x.note ? `<br><span style="color:#444">Note: ${esc(x.note)}</span>` : ''}</li>`; };
  return `<div style="font-family:system-ui,sans-serif;max-width:640px"><h2>Today's sponsor updates: ${esc(compName)}</h2>
  ${[...byEvent.entries()].map(([ev, xs]) => `<h3 style="margin-bottom:4px">${esc(ev)}</h3><ul>${xs.map(line).join('')}</ul>`).join('')}
  <p><a href="${site}">Open Switchback</a> &middot; Manage &rarr; Prizes shows the full make-and-deliver list.</p></div>`;
}
export async function digestTick(env, now = Date.now()) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return {sent: 0};
  const day = localDate(now, TZ), d = await getDoc(env, 'sponsorDigest/' + day);
  if (!d?.entries?.length || d.sent) return {sent: 0};
  const site = env.SITE_URL || 'https://events.minirockrumble.com', byComp = {};
  d.entries.forEach(x => { if (x.compId) (byComp[x.compId] = byComp[x.compId] || []).push(x); });
  let sent = 0;
  for (const [compId, list] of Object.entries(byComp)) {
    const comp = await getDoc(env, 'competitions/' + compId), to = await organizerEmails(env, compId).catch(() => []); if (!to.length) continue;
    const r = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'},
      body: JSON.stringify({from: env.MAIL_FROM, to, subject: `Sponsor updates today: ${comp?.name || 'your competition'}`, html: digestEmail(comp?.name || '', list, site)})});
    if (r.ok) sent++;
  }
  await patchDoc(env, 'sponsorDigest/' + day, {sent: true});
  return {sent};
}

// POST /api/sponsor-nudge {cid, sid, idToken}: an organizer reminds one sponsor about their overdue prizes at one event.
// One email to that sponsor's Sponsor-access contacts, at most once a day per sponsor per event (contest nudges.{sid}).
export function nudgeEmail(sponsorName, c, items, site) {
  return `<div style="font-family:system-ui,sans-serif;max-width:600px"><h2>A friendly reminder from ${esc(c.name)}</h2>
  <p>Hi ${esc(sponsorName)} team, the organizers are checking on ${items.length === 1 ? 'a prize that was' : 'prizes that were'} due:</p>
  <ul>${items.map(p => `<li><b>${esc(p.title)}</b> (${esc(where(c, p))}), due ${esc(p.make.by)}, ${esc(STATUS[p.make.status || 'todo'])}</li>`).join('')}</ul>
  <p><a href="${site}/#/sponsor" style="display:inline-block;background:#c4501b;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Open My sponsor work</a></p>
  <p style="color:#666;font-size:12px">Update each prize there (In progress, Complete, Delivered) and the organizers see it right away. Thank you for supporting the event!</p></div>`;
}
export async function onSponsorNudge({request, env}) {
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const {cid, sid, idToken} = b || {};
  if (!/^[\w-]{1,80}$/.test(cid || '') || !/^[\w-]{1,80}$/.test(sid || '') || !idToken) return json({error: 'bad request'}, 400);
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return json({error: 'Email is not set up.'});
  const u = await who(env, idToken); if (!u?.email) return json({error: 'not signed in'}, 401);
  const c = await getDoc(env, 'contests/' + cid); if (!c?.compId) return json({error: 'event not found'}, 404);
  if (c.practice) return json({error: 'Practice events don\u2019t email sponsors.'}, 400);
  const admin = await getDoc(env, 'admins/' + u.localId);
  if (!admin && !(await organizerEmails(env, c.compId).catch(() => [])).includes(u.email.toLowerCase())) return json({error: 'organizers only'}, 403);
  const now = Date.now(), today = localDate(now, TZ);
  if (c.nudges?.[sid] && localDate(c.nudges[sid], TZ) === today) return json({sent: 0, error: 'This sponsor was already nudged today.'});
  const items = (await listDocs(env, `contests/${cid}/prizes`)).filter(p => p.sponsorId === sid && p.make?.needed && ['todo', 'progress'].includes(p.make.status || 'todo') && p.make.by && p.make.by < today);
  if (!items.length) return json({sent: 0, error: 'Nothing from this sponsor is overdue.'});
  const to = (await listDocs(env, 'sponsorAccess')).filter(a => a.compId === c.compId && a.sid === sid).map(a => a.email).filter(Boolean).slice(0, 10);
  if (!to.length) return json({sent: 0, error: 'This sponsor has no Sponsor access emails. Add one on the Sponsors page.'});
  const sp = await getDoc(env, `competitions/${c.compId}/sponsors/${sid}`), site = new URL(request.url).origin;
  const r = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'},
    body: JSON.stringify({from: env.MAIL_FROM, to, reply_to: u.email, subject: `Reminder: prizes for ${c.name}`, html: nudgeEmail(sp?.name || items[0].sponsor || '', c, items, site)})});
  if (!r.ok) return json({sent: 0, error: 'Email service said ' + r.status}, 502);
  await patchDoc(env, 'contests/' + cid, {nudges: {...(c.nudges || {}), [sid]: now}});
  return json({sent: to.length});
}
