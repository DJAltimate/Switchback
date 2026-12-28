// POST /api/confirm (called from src/worker.js)
// Emails the signed-in person a confirmation with the rules for the classes they entered.
// Variables and secrets (Cloudflare Worker > Settings > Variables and Secrets): FIREBASE_API_KEY, FIREBASE_PROJECT_ID, RESEND_API_KEY, MAIL_FROM
import {fmtDays} from '../public/lib/regwindow.js';
import {icsText, icsMany, calEvents, b64} from '../public/lib/ics.js';
import {kidName} from '../public/lib/youth.js';
import {practiceNote} from '../public/lib/practice.js';
import {mailLimited} from './signinlink.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function fromFS(v) {
  if (v == null) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('referenceValue' in v) return v.referenceValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFS);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, fromFS(x)]));
  return null;
}
const doc = d => fromFS({mapValue: {fields: d.fields || {}}});
export const fromFirestore = doc;
// "You, Turbo x2" for one class; older entries just say how many entries.
function whoIn(e, kid) {
  const n = e.counts?.[kid] || 0;
  if (!e.self) return `${n} entr${n > 1 ? 'ies' : 'y'}`;
  const parts = [], m = Number(e.self[kid]) || 0; if (m) parts.push(m > 1 ? `you \u00d7${m}` : 'you');
  (e.kidCounts?.[kid] || []).forEach((x, j) => { if (Number(x)) parts.push(Number(x) > 1 ? `${kidName(e, j)} \u00d7${x}` : kidName(e, j)); });
  return parts.join(', ') || `${n} entr${n > 1 ? 'ies' : 'y'}`;
}
// The classes this registration is on the waitlist for.
const waiting = (contest, entry) => (contest.classes || []).filter(k => Number(entry.wait?.[k.id]?.n) > 0);
export function buildEmail(contest, entry, site = '', cid = '') {
  const ck = site && cid ? `${site}/#/c/${cid}/ck/${entry.uid || ''}` : '';
  const picked = (contest.classes || []).filter(k => entry.counts?.[k.id]), waits = waiting(contest, entry);
  const others = (contest.dates || []).filter(d => d.date).map(d => `${esc(d.label)} ${esc(d.date)}`);
  const dates = (contest.start ? [esc(fmtDays(contest)), ...others] : others).join('<br>');
  return `<div style="font-family:system-ui,sans-serif;max-width:600px">${practiceNote(contest)}
  <h2>${picked.length || !waits.length ? `You're registered for ${esc(contest.name)}` : `You're on the waitlist for ${esc(contest.name)}`}</h2>
  <p>Hi ${esc(String(entry.name).split(' ')[0])}, thanks for signing up.</p>
  <p><b>When:</b><br>${dates || 'To be announced'}</p><p><b>Where:</b> ${esc(contest.location)}</p>
  ${ck ? `<div style="text-align:center;margin:16px 0"><img src="${site}/api/qr.png?d=${encodeURIComponent(ck)}" width="200" height="200" alt="Your check-in code"><div style="color:#666;font-size:13px">Show this code at the check-in table. It's also on the event page when you're signed in.</div></div>` : ''}
  ${picked.length || !waits.length ? `<h3>Your classes</h3><ul>${picked.map(k => `<li><b>${esc(k.name)}</b> (${esc(whoIn(entry, k.id))})</li>`).join('')}</ul>` : ''}
  ${waits.length ? `<p><b>Waitlist:</b> ${waits.map(k => esc(k.name)).join(', ')} ${waits.length > 1 ? 'are' : 'is'} full. You're in line, and we'll move you in and email you if a spot opens.</p>` : ''}
  <p>Entry fees are collected at check-in: ${[...picked, ...waits.filter(k => !picked.includes(k))].map(k => `${esc(k.name)} $${k.feeAdult} (18+) / $${k.feeYoung} (17 and under)`).join('; ')}.</p>
  ${entry.setup ? '<p><b>Setup volunteer:</b> thank you for offering to help with setup. We will contact you with details.</p>' : ''}
  ${entry.judge && entry.judge !== 'no' ? '<p><b>Judge volunteer:</b> thank you for offering to judge. Training is provided on contest day.</p>' : ''}
  ${contest.generalRules ? `<h3>General rules</h3><div style="white-space:pre-wrap">${esc(contest.generalRules)}</div>` : ''}
  ${picked.map(k => `<h3>${esc(k.name)} rules</h3><div style="white-space:pre-wrap">${esc(k.rules || 'No extra rules posted.')}</div>`).join('')}
  <p style="color:#666;font-size:12px">Please do not reply with any information about children. We collect that in person.</p></div>`;
}
// Registering for several dates at once sends one email: the first date in full, then a short part for each other
// date (entered now, or requested for when it opens), with one calendar file for them all. others = [{contest, entry,
// cid, requested}].
export function othersHTML(others, site = '') {
  if (!others?.length) return '';
  return `<h3>Your other dates</h3><ul>${others.map(o => { const picked = (o.contest.classes || []).filter(k => o.entry.counts?.[k.id]);
    return `<li><b>${esc(o.contest.name)}</b>${o.contest.start ? ` (${esc(fmtDays(o.contest))})` : ''}: ${o.requested ? 'requested. Registration for this date isn\u2019t open yet. You\u2019ll be entered automatically when it opens, and we\u2019ll email you.' : `registered${picked.length ? ` in ${picked.map(k => esc(k.name)).join(', ')}` : ''}${waiting(o.contest, o.entry).length ? `, on the waitlist for ${waiting(o.contest, o.entry).map(k => esc(k.name)).join(', ')}` : ''}.`}${o.contest.location ? `<br>Where: ${esc(o.contest.location)}` : ''}${site ? `<br><a href="${site}/#/c/${o.cid}/info">Event page</a>` : ''}</li>`; }).join('')}</ul>
  <p>Each date\u2019s entry fees are collected at that date\u2019s check-in. To skip a date, open My registrations on the competition page.</p>`;
}
export function calAttachMany(list, site, env) {
  const use = list.filter(x => calEvents(x.c, x.entry, x.cid).length); if (!use.length) return {};
  return {attachments: [{filename: 'invite.ics', content: b64(icsMany(use, {site, method: 'REQUEST', organizer: env.MAIL_FROM})), content_type: 'text/calendar; method=REQUEST; charset=UTF-8'}]};
}
// The calendar invite that goes with an email (Gmail, Outlook and Apple Mail offer "Add to calendar").
export function calAttach(contest, entry, cid, site, env, method = 'REQUEST') {
  if (!calEvents(contest, entry, cid).length) return {};
  const ics = icsText(contest, entry, {cid, site, method, seq: contest.calSeq || 0, organizer: env.MAIL_FROM});
  return {attachments: [{filename: method === 'CANCEL' ? 'cancel.ics' : 'invite.ics', content: b64(ics), content_type: `text/calendar; method=${method}; charset=UTF-8`}]};
}
export async function onRequestPost({request, env}) {
  const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
  try {
    const {contestId, idToken, more} = await request.json();
    const moreIds = (Array.isArray(more) ? more : []).filter(x => typeof x === 'string' && /^[\w-]+$/.test(x) && x !== contestId).slice(0, 12);
    if (!contestId || !idToken || !/^[\w-]+$/.test(contestId)) return json({error: 'bad request'}, 400);
    const lk = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${env.FIREBASE_API_KEY}`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({idToken})});
    if (!lk.ok) return json({error: 'not signed in'}, 401);
    const u = (await lk.json()).users?.[0];
    if (!u || !u.emailVerified) return json({error: 'email not verified'}, 403);
    const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/contests/${contestId}`;
    const [cr, er] = await Promise.all([fetch(base), fetch(`${base}/entries/${u.localId}`, {headers: {authorization: 'Bearer ' + idToken}})]);
    if (!cr.ok || !er.ok) return json({error: 'entry not found'}, 404);
    const contest = doc(await cr.json()), entry = doc(await er.json());
    if (entry.email && String(entry.email).toLowerCase() !== String(u.email).toLowerCase()) return json({error: 'email mismatch'}, 403);
    if (await mailLimited(env, u.localId)) return json({error: 'too many emails, try again later'}, 429);
    const site = new URL(request.url).origin, root = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/contests/`, auth = {headers: {authorization: 'Bearer ' + idToken}};
    // Other dates registered or requested in the same go: read as the signed-in person, so only their own.
    const others = (await Promise.all(moreIds.map(async cid => {
      const c = await fetch(root + cid); if (!c.ok) return null; const oc = doc(await c.json());
      const e = await fetch(`${root}${cid}/entries/${u.localId}`, auth); if (e.ok) { const oe = doc(await e.json()); return oe.withdrawn ? null : {contest: oc, entry: oe, cid}; }
      const q = await fetch(`${root}${cid}/requests/${u.localId}`, auth); if (q.ok) { const oq = doc(await q.json()); return oq.entry ? {contest: oc, entry: oq.entry, cid, requested: true} : null; }
      return null;
    }))).filter(Boolean);
    const one = {...entry, uid: u.localId, email: u.email}, cal = others.length
      ? calAttachMany([{c: contest, entry: one, cid: contestId}, ...others.map(o => ({c: o.contest, entry: {...o.entry, uid: u.localId, email: u.email}, cid: o.cid, desc: o.requested ? `You asked to be entered in ${o.contest.name || 'this event'} when registration opens.` : ''}))], site, env)
      : calAttach(contest, one, contestId, site, env, 'REQUEST');
    const html = buildEmail(contest, entry, site, contestId).replace(/<\/div>$/, othersHTML(others, site) + '</div>');
    const r = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'},
      body: JSON.stringify({from: env.MAIL_FROM, to: [u.email], subject: others.length ? `You're registered: ${contest.name} and ${others.length} more date${others.length === 1 ? '' : 's'}` : `${Object.keys(entry.counts || {}).length || !waiting(contest, entry).length ? 'You\'re registered' : 'You\'re on the waitlist'}: ${contest.name}`, html, ...cal})});
    return r.ok ? json({ok: true}) : json({error: 'email failed'}, 502);
  } catch (e) { return json({error: 'server error'}, 500); }
}
