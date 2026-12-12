// POST /api/results-email {cid, idToken, test}: emails every entrant their runs, scores and placings.
// Only an organizer can send: entries (with emails) are read using the caller's own sign-in, which Firestore only
// allows for organizers. test: true sends one sample (the first entrant's) to the organizer instead.
import {fromFirestore} from './confirm.js';
import {rankClass, fmtTime} from '../public/lib/scoring.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
async function listAs(env, path, token) {
  const out = []; let page = '';
  do {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${path}?pageSize=300${page ? '&pageToken=' + page : ''}`, {headers: token ? {authorization: 'Bearer ' + token} : {}});
    if (!r.ok) throw Object.assign(new Error('read ' + path + ' ' + r.status), {status: r.status});
    const d = await r.json(); (d.documents || []).forEach(x => out.push({id: x.name.split('/').pop(), ...fromFirestore(x)})); page = d.nextPageToken || '';
  } while (page);
  return out;
}
export function resultsEmail(c, entry, runs, scores, site) {
  const mine = runs.filter(r => r.uid === entry.id), rows = mine.map(r => {
    const k = (c.classes || []).find(x => x.id === r.classId) || {}, ranked = rankClass(scores.filter(s => s.classId === r.classId && s.status === 'final')), me = ranked.find(s => (s.runId || s.id) === r.id);
    return {k, r, me, of: ranked.length, podium: ranked.slice(0, 3)};
  });
  const best = rows.filter(x => x.me).sort((a, b) => a.me.rank - b.me.rank)[0];
  return `<div style="font-family:system-ui,sans-serif;max-width:620px">
  <h2>${esc(c.name)}: your results</h2>
  <p>Hi ${esc(String(entry.name).split(' ')[0])}, thanks for driving${best && best.me.rank <= 3 ? `, and congratulations on <b>${ord(best.me.rank)} place</b> in ${esc(best.k.name)}` : ''}!</p>
  <table style="border-collapse:collapse;width:100%">${rows.map(x => `<tr><td style="padding:8px;border-top:1px solid #ddd"><b>${esc(x.k.name)}</b><br><span style="color:#666">${esc(x.r.display)}${x.r.carName ? ' &middot; ' + esc(x.r.carName) : ''}</span></td>
    <td style="padding:8px;border-top:1px solid #ddd;text-align:right">${x.me ? `<b>${ord(x.me.rank)}</b> of ${x.of}<br>${x.me.total} pts &middot; ${fmtTime(x.me.timeMs)}${x.me.timedOut ? ' (timed out)' : ''}` : '<span style="color:#666">no score</span>'}</td></tr>`).join('')}</table>
  <h3>Podiums</h3>${rows.map(x => `<p><b>${esc(x.k.name)}</b><br>${x.podium.map(s => `${ord(s.rank)}: ${esc(s.display)} (${s.total} pts, ${fmtTime(s.timeMs)})`).join('<br>') || 'No scores'}</p>`).join('')}
  <p><a href="${site}/#/c/${c.id}/results">Full results</a> &middot; <a href="${site}/#/me">Your garage and history</a></p></div>`;
}
export async function onResultsEmail({request, env}) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return json({error: 'Email is not set up (RESEND_API_KEY, MAIL_FROM).'}, 503);
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const {cid, idToken, test} = b || {};
  if (!/^[\w-]{1,80}$/.test(cid || '') || !idToken) return json({error: 'bad request'}, 400);
  let entries; try { entries = await listAs(env, `contests/${cid}/entries`, idToken); } catch (e) { return json({error: e.status === 403 ? 'organizers only' : e.message}, e.status === 403 ? 403 : 500); }
  const [cr, runs, scores] = await Promise.all([fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/contests/${cid}`).then(r => r.json()), listAs(env, `contests/${cid}/runs`), listAs(env, `contests/${cid}/scores`)]);
  const c = {id: cid, ...fromFirestore(cr)}, site = new URL(request.url).origin;
  const to = entries.filter(e => e.email && runs.some(r => r.uid === e.id && r.state === 'done'));
  let me = ''; try { me = JSON.parse(atob(idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || ''; } catch (e) {}
  const msgs = (test ? to.slice(0, 1).map(e => ({...e, email: me})) : to).map(e => ({from: env.MAIL_FROM, to: [e.email], subject: `${c.name}: your results`, html: resultsEmail(c, e, runs, scores, site)}));
  let sent = 0;
  for (let i = 0; i < msgs.length; i += 100) {
    const r = await fetch('https://api.resend.com/emails/batch', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'}, body: JSON.stringify(msgs.slice(i, i + 100))});
    if (r.ok) sent += Math.min(100, msgs.length - i); else return json({sent, error: 'Email service said ' + r.status + ': ' + (await r.text()).slice(0, 200)}, 502);
  }
  return json({sent, of: to.length, test: !!test});
}
