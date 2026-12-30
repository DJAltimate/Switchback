// POST /api/reg-changed {cid, uid, idToken}: a driver changed their registration (or withdrew).
//  - Their runs follow: a dropped class or youth driver's waiting run is deleted, and waiting runs keep the right name.
//    Runs that were called or scored are never touched (public/lib/runmatch.js).
//  - When the driver is already checked in (or withdrew), and it's competition hours, the organizers and the moderators
//    with a check-in job get a phone alert, if they turned alerts on for this event. Phone alerts only, never email.
// The driver's own phone asks for this after saving, and so does any organizer's screen that sees the change, so it may
// run twice: contests/{cid}/private/regchange.told remembers what staff were told, saved in one step with the runs.
import {syncRuns, changeAlert} from '../public/lib/runmatch.js';
import {modActive} from '../public/lib/roles.js';
import {inLiveHours} from '../public/lib/regwindow.js';
import {practiceTitle} from '../public/lib/practice.js';
import {sendOne} from './push.js';
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
const DESK = ['present', 'tech', 'pay', 'walkin'];

export async function onRegChanged({request, env}, fs) {
  if (!fs.hasSA(env)) return json({ok: false, reason: 'service account not set up (GOOGLE_SA_KEY)'});
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const {cid, uid, idToken} = b || {};
  if (!/^[\w-]{1,80}$/.test(cid || '') || !/^[\w-]{1,128}$/.test(uid || '') || !idToken) return json({error: 'bad request'}, 400);
  // Only the driver and the event's team can open this registration, so reading it with their own sign-in is the check.
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/contests/${cid}/entries/${uid}`, {headers: {authorization: 'Bearer ' + idToken}});
  if (!r.ok) return json({error: r.status === 404 ? 'no such registration' : 'not allowed'}, r.status === 404 ? 404 : 403);
  try { return json(await regChanged(env, fs, cid, uid, new URL(request.url).origin)); } catch (e) { return json({error: e.message}, 500); }
}

export async function regChanged(env, fs, cid, uid, site, now = Date.now()) {
  const c = await fs.getDoc(env, `contests/${cid}`); if (!c) return {error: 'no such contest'};
  for (let go = 0; go < 3; go++) {
    // Runs before the registration: the desk saves both together, so a run seen here is on the registration read after it.
    const runs = await fs.listDocs(env, `contests/${cid}/runs`), [e, log] = await Promise.all([fs.getDoc(env, `contests/${cid}/entries/${uid}`), fs.getDoc(env, `contests/${cid}/private/regchange`)]);
    if (!e) return {error: 'no such registration'};
    const p = syncRuns(e, c.classes || [], runs), when = Object.fromEntries(runs.map(r => [r.id, r._updateTime])), at = id => ({path: `contests/${cid}/runs/${id}`, updateTime: when[id]});
    const withdrawn = !!e.withdrawn, watch = (e.present || withdrawn) && inLiveHours(c, now), told = log?.told || {}, had = told[uid] || [];
    const keys = withdrawn ? ['withdrawn'] : [...p.added, ...p.removed].map(x => x.key), news = watch && (keys.some(k => !had.includes(k)) || (!withdrawn && p.renamed.length > 0));
    const ops = [...p.del.map(id => ({...at(id), del: true})), ...Object.entries(p.set).map(([id, set]) => ({...at(id), set}))];
    if (watch && JSON.stringify(keys) !== JSON.stringify(had)) { const {[uid]: _, ...rest} = told; ops.push({path: `contests/${cid}/private/regchange`, set: {told: keys.length ? {...rest, [uid]: keys} : rest}, updateTime: log?._updateTime || ''}); }
    if (ops.length && !await fs.commitDocs(env, ops)) continue;   // the desk, a judge or another phone got in first: look again
    const sent = news ? await tellStaff(env, fs, {...c, id: cid}, DESK, uid, {...changeAlert(e, {...p, withdrawn}), tag: 'reg-' + uid, url: `${site}/#/c/${cid}/checkin`}, now) : 0;
    return {removed: p.del.length, updated: Object.keys(p.set).length, told: news, sent};
  }
  return {error: 'busy, try again'};
}

// A phone alert to an event's admins, organizers and the moderators with one of these jobs (jobs), except the driver it is about (uid).
export async function tellStaff(env, fs, c, jobs, uid, msg, now) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return 0;
  const [phones, team, admins] = await Promise.all([fs.listDocs(env, `contests/${c.id}/push`), fs.teamMembers(env, c.compId), fs.listDocs(env, 'admins')]);
  const emails = new Set(team.filter(m => m.role === 'organizer' || (modActive(m, c.id, now) && jobs.some(p => m.perms?.includes(p)))).map(m => String(m.email).toLowerCase())), boss = new Set(admins.map(a => a.id));
  msg = {...msg, title: practiceTitle(c, msg.title)};
  const subs = phones.filter(p => p.id !== uid && (boss.has(p.id) || emails.has(String(p.email || '').toLowerCase()))).flatMap(p => Object.values(p.subs || {}).slice(0, 5)).filter(s => s?.endpoint && s.keys?.p256dh && s.keys?.auth && /^https:\/\//.test(s.endpoint)).slice(0, 25);
  const got = await Promise.all(subs.map(s => sendOne(env, s, msg).catch(() => 0)));
  return got.filter(st => st >= 200 && st < 300).length;
}
