// Server jobs that need the service account (GOOGLE_SA_KEY) and, for backups, the R2 bucket binding BACKUPS.
//   POST /api/reg-sync {cid}          after any registration change: move waitlisted people into open spots, email them,
//                                     and refresh the public spots-left numbers.
//   GET  /api/backups (admin)         list backups;  GET /api/backups/<name> (admin) download one;  POST /api/backups (admin) back up now
//   cron (every 10 min)              results and prizes emails that are due (resultsmail.js), then registration timing (regjobs.js),
//                                     then multi-date registration (multijobs.js)
//   cron (every 10 min), last        drivers' emails of events not done yet move to their own records (contacts.js)
//   cron (nightly)                    back up everything to R2, keep 30 days, and sweep every open registration's waitlist.
import {digestTick} from './sponsorupdate.js';
import {hasSA, getDoc, listDocs, patchDoc, allDocs} from './gfs.js';
import {promotions, classUsage} from '../public/lib/waitlist.js';
import {regChanged} from './regchange.js';
import * as gfs from './gfs.js';
import {regState} from '../public/lib/regwindow.js';
import {regTick} from './regjobs.js';
import {emailsTick, moveEmails, emailOf, sweep, SWEEP_COST} from './contacts.js';
import {resultsTick} from './resultsmail.js';
import {multiTick} from './multijobs.js';
import {sponsorTick} from './sponsorjobs.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
async function mail(env, to, subject, html) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM || !to) return false;
  const r = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'}, body: JSON.stringify({from: env.MAIL_FROM, to: [to], subject, html})});
  return r.ok;
}

// ---- waitlists ----
export async function syncContest(env, cid, site, moved = []) {
  const c = await getDoc(env, `contests/${cid}`); if (!c) return {error: 'no such contest'};
  const classes = c.classes || [], entries = await listDocs(env, `contests/${cid}/entries`), done = [];
  for (const p of promotions(entries, classes)) {
    const e = entries.find(x => x.id === p.entryId); if (!e?.wait?.[p.classId]) continue;
    const counts = {...(e.counts || {}), [p.classId]: (e.counts?.[p.classId] || 0) + p.n}, wait = {...e.wait}; delete wait[p.classId];
    try { e._updateTime = (await patchDoc(env, `contests/${cid}/entries/${e.id}`, {counts, wait}, {updateTime: e._updateTime}))?.updateTime; } catch (x) { continue; }   // changed meanwhile: next sync
    e.counts = counts; e.wait = wait; done.push({e, classId: p.classId, n: p.n});
  }
  // People an organizer moved in by hand get the same email.
  for (const m of moved) { const e = entries.find(x => x.id === m.entryId); if (e && e.counts?.[m.classId] && !done.some(d => d.e.id === e.id && d.classId === m.classId)) done.push({e, classId: m.classId, n: e.counts[m.classId]}); }
  const use = classUsage(entries, classes); Object.values(use).forEach(u => { u.line = u.line.map(w => ({id: w.id, n: w.n, ts: w.ts})); });
  await patchDoc(env, `contests/${cid}/live/classes`, {use, at: Date.now()});
  for (const d of done) {
    const k = classes.find(x => x.id === d.classId) || {};
    await mail(env, await emailOf(env, cid, d.e), `You're in: ${k.name} at ${c.name}`, `<div style="font-family:system-ui,sans-serif;max-width:600px"><h2>A spot opened up. You're in!</h2>
      <p>Hi ${esc(String(d.e.name || '').split(' ')[0])}, you were on the waitlist for <b>${esc(k.name)}</b> at <b>${esc(c.name)}</b>, and a spot opened. You're now entered${d.n > 1 ? ` with ${d.n} drivers` : ''}.</p>
      <p>Entry fees are collected at check-in. If you can't make it any more, please update your registration so the next person can have the spot.</p>
      <p><a href="${site}/#/c/${cid}/register">See your registration</a></p></div>`);
  }
  if (done.length) await mail(env, env.ADMIN_EMAIL || env.BUG_EMAIL, `Waitlist: ${done.length} moved in at ${c.name}`, `<div style="font-family:system-ui,sans-serif"><p>Moved in from the waitlist:</p><ul>${done.map(d => `<li>${esc(d.e.name)}: ${esc((classes.find(x => x.id === d.classId) || {}).name)}</li>`).join('')}</ul></div>`);
  // An older copy of the app still saves the email in the registration: move it to where only organizers can read it.
  if (c.emailsAt) await moveEmails(env, cid, 'entries', entries).catch(() => {});   // changed meanwhile: next sync
  // Someone already checked in who gets a spot needs their new entry ticked at the desk, like any other change.
  for (const d of done.filter(d => d.e.present).slice(0, 3)) await regChanged(env, gfs, cid, d.e.id, site).catch(() => {});
  return {moved: done.length};
}
export async function onRegSync({request, env}) {
  if (!hasSA(env)) return json({ok: false, reason: 'service account not set up (GOOGLE_SA_KEY)'});
  let b = {}; try { b = await request.json(); } catch (e) {}
  if (!/^[\w-]{1,80}$/.test(b.cid || '')) return json({error: 'bad request'}, 400);
  const moved = (Array.isArray(b.moved) ? b.moved : []).slice(0, 5).filter(m => /^[\w-]{1,128}$/.test(m?.entryId || '') && /^[\w-]{1,40}$/.test(m?.classId || ''));
  // A judge just unlocked: work out whether they are also one of the drivers under another account.
  if (b.judge) { try { const c = await getDoc(env, `contests/${b.cid}`); if (c?.emailsAt) await sweep(env, c); return json({ok: true}); } catch (e) { return json({error: e.message}, 500); } }
  try { return json(await syncContest(env, b.cid, new URL(request.url).origin, moved)); } catch (e) { return json({error: e.message}, 500); }
}

// ---- backups ----
// Everything in the database, so a new collection is backed up without being listed here (one request per 500 documents).
// Left out: results (organizers' screens rebuild them from runs and scores), driver cards (turning
// one off deletes it, so no copy is kept; the app rebuilds it from the driver's settings), and judge PIN tries and clock checks, which
// only matter for minutes.
const SKIP = new Set(['results', 'pinTries', 'clocks', 'driverCards']);
export async function backupNow(env, why = 'nightly') {
  if (!hasSA(env)) throw new Error('Service account not set up (GOOGLE_SA_KEY).');
  if (!env.BACKUPS) throw new Error('R2 bucket not connected (BACKUPS).');
  const budget = {left: 40, partial: false}, docs = await allDocs(env, budget, path => !SKIP.has(path.split('/').at(-2)));
  const day = new Date().toISOString().slice(0, 10), name = `switchback-${day}${why === 'manual' ? '-' + new Date().toISOString().slice(11, 16).replace(':', '') : ''}.json.gz`;
  const body = JSON.stringify({format: 'switchback-backup', v: 1, project: env.FIREBASE_PROJECT_ID, at: new Date().toISOString(), why, partial: budget.partial, count: docs.length, docs});
  const gz = await new Response(new Blob([body]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  await env.BACKUPS.put(name, gz, {httpMetadata: {contentType: 'application/gzip'}, customMetadata: {count: String(docs.length), partial: String(budget.partial)}});
  // keep 30 days of nightly copies (hand-made ones too)
  const list = await env.BACKUPS.list({prefix: 'switchback-'}), cutoff = Date.now() - 30 * 864e5;
  for (const o of list.objects) if (o.uploaded.getTime() < cutoff) await env.BACKUPS.delete(o.key);
  return {name, count: docs.length, bytes: gz.byteLength, partial: budget.partial};
}
async function isAdmin(env, idToken) {
  let uid = ''; try { uid = JSON.parse(atob(idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).user_id || ''; } catch (e) {}
  if (!/^[\w-]{1,128}$/.test(uid)) return false;
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/admins/${uid}`, {headers: {authorization: 'Bearer ' + idToken}});
  return r.ok;   // only an admin can read their own admins/ document as existing
}
export async function onBackups({request, env}) {
  const url = new URL(request.url), auth = (request.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!auth || !await isAdmin(env, auth)) return json({error: 'admins only'}, 403);
  if (!env.BACKUPS) return json({error: 'R2 bucket not connected (BACKUPS)', setup: !!hasSA(env)}, 503);
  const name = decodeURIComponent(url.pathname.replace(/^\/api\/backups\/?/, ''));
  if (request.method === 'POST') { try { return json(await backupNow(env, 'manual')); } catch (e) { return json({error: e.message}, 500); } }
  if (name) { if (!/^switchback-[\w-]+\.json\.gz$/.test(name)) return json({error: 'bad name'}, 400); const o = await env.BACKUPS.get(name); if (!o) return json({error: 'not found'}, 404);
    return new Response(o.body, {headers: {'content-type': 'application/gzip', 'content-disposition': `attachment; filename="${name}"`}}); }
  const list = await env.BACKUPS.list({prefix: 'switchback-'});
  return json({backups: list.objects.map(o => ({name: o.key, bytes: o.size, at: o.uploaded, count: Number(o.customMetadata?.count || 0), partial: o.customMetadata?.partial === 'true'})).sort((a, b) => b.name.localeCompare(a.name))});
}
// Nightly: backup, then waitlist sweep for contests with registration open.
// Two schedules (wrangler.jsonc "triggers"): the first backs up, the second sweeps waitlists, so each stays within
// the request limit of one run.
export async function scheduled(event, env, ctx) {
  ctx.waitUntil((async () => {
    if (event.cron === '0 4 * * *') { if (hasSA(env)) { try { await digestTick(env); } catch (e) {} } return; }
    if (event.cron === '0 14 * * *') { if (hasSA(env)) { try { await sponsorTick(env); } catch (e) {} } return; }
    if (event.cron === '*/10 * * * *') { if (!hasSA(env)) return;
      const budget = {left: 42};   // all three jobs share one run's outside requests; registration waits for the next run if emails used them up
      try { await resultsTick(env, Date.now(), budget); } catch (e) {}
      if (budget.left >= 20) { try { await regTick(env, Date.now(), budget); } catch (e) {} }
      if (budget.cs) { try { await multiTick(env, Date.now(), budget, budget.cs); } catch (e) {} }
      if (budget.cs) { try { await emailsTick(env, Date.now(), budget, budget.cs); } catch (e) {} }
      return;
    }
    if (event.cron === env.CRON_SWEEP || /^30 /.test(event.cron || '')) {
      try { if (hasSA(env)) { const cs = await listDocs(env, 'contests'), open = cs.filter(x => regState(x).open); for (const c of open) await syncContest(env, c.id, env.SITE_URL || 'https://events.minirockrumble.com');
        let left = 46 - 5 * open.length; for (const c of cs.filter(x => x.emailsAt && regState(x).why !== 'ended')) { if ((left -= SWEEP_COST) < 0) break; await sweep(env, c).catch(() => {}); } } } catch (e) {}
      return;
    }
    if (!hasSA(env) || !env.BACKUPS) return;   // not set up yet
    const warn = (subject, text) => mail(env, env.ADMIN_EMAIL || env.BUG_EMAIL, subject, `<p>${esc(text)}</p>`).catch(() => {});
    try { const r = await backupNow(env); if (r.partial) await warn('Switchback backup is incomplete', `Last night's backup stopped after ${r.count} records because the database has outgrown one run. Older backups are still there.`); } catch (e) { await warn('Switchback backup failed', e.message); }
  })());
}
