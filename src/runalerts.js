// Sends every run alert (public/lib/runalerts.js decides who gets what).
//   POST /api/run-alerts {cid, idToken, start?, again?}: a judge's or team member's phone just changed the line. The server
//       reads the line itself, so nothing in the request says who gets an alert. start = the contest was just started;
//       again = send a called driver's alert once more (a run id).
//   Every minute (alertsTick): for events under way, checks for calls whose phone lost its signal before asking, and
//       tells organizers when it's time to start the contest.
// contests/{cid}/private/alerts = {runs: what each run was sent since startAt, sig: the runs at the line then, startFor}. It is saved before
// anything is sent, and only if nobody else changed it, so two phones asking at once can't send the same alert twice.
import {planAlerts, alertText, missedAlert, contestStarted, startWindow, isLeft, START_BEFORE} from '../public/lib/runalerts.js';
import {planSchedule, cycleTimes} from '../public/lib/schedule.js';
import {slotList} from '../public/lib/slotlist.js';
import {practiceTitle} from '../public/lib/practice.js';
import {sendOne} from './push.js';
import {tellStaff} from './regchange.js';
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
const LINE = ['order', 'calls'], MIN = 60e3, WATCH = 'config/liveAlerts', AGAIN = 15e3;
const uidOf = t => { try { return JSON.parse(atob(String(t).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).user_id || ''; } catch (e) { return ''; } };
const sigOf = runs => runs.filter(r => r.state === 'called' || r.state === 'running').map(r => `${r.id}:${r.state}:${r.calledAt || 0}`).sort().join('|');

// A judge of this event, or anyone on its team: both checked by opening a record only they can, with their own sign-in.
async function mayAsk(env, cid, idToken) {
  const uid = uidOf(idToken); if (!/^[\w-]{1,128}$/.test(uid)) return false;
  const open = p => fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/contests/${cid}/${p}`, {headers: {authorization: 'Bearer ' + idToken}}).then(r => r.status);
  if (await open('judges/' + uid) === 200) return true;
  return [200, 404].includes(await open('links/same'));   // not there yet is fine: only the team gets that far
}
export async function onRunAlerts({request, env}, fs) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return json({sent: 0, error: 'Phone alerts are not set up (VAPID keys missing).'}, 503);
  if (!fs.hasSA(env)) return json({sent: 0, error: 'Server is missing GOOGLE_SA_KEY.'}, 503);
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const {cid, idToken, start, again} = b || {};
  if (!/^[\w-]{1,80}$/.test(cid || '') || !idToken || (again && !/^[\w-]{1,128}$/.test(again))) return json({error: 'bad request'}, 400);
  if (!await mayAsk(env, cid, idToken)) return json({error: 'judges and the event\u2019s team only'}, 403);
  const site = new URL(request.url).origin, now = Date.now();
  try {
    if (start) await watch(env, fs, {[cid]: now + 14 * 60 * MIN}, now).catch(() => {});
    return json(await (again ? sendAgain(env, fs, cid, again, site, now) : runAlerts(env, fs, cid, site, now)));
  } catch (e) { return json({error: e.message}, 500); }
}

export async function runAlerts(env, fs, cid, site, now = Date.now()) {
  const [c, start] = await Promise.all([fs.getDoc(env, `contests/${cid}`), fs.getDoc(env, `contests/${cid}/live/start`)]);
  if (!c) return {error: 'no such contest'}; if (!start?.at) return {sent: 0, started: false};
  for (let go = 0; go < 4; go++) {
    // What was sent before, then the runs: the other way round, a slow request could put an older line over a newer one.
    const log = await fs.getDoc(env, `contests/${cid}/private/alerts`), runs = (await fs.listDocs(env, `contests/${cid}/runs`)).filter(r => r.classId).map(r => ({...r, courseId: r.courseId || (c.classes || []).find(k => k.id === r.classId)?.courseId}));
    if (!contestStarted(start, runs, now)) return {sent: 0, started: false};
    const p = planAlerts({rows: await lineOf(env, fs, cid, c, runs, now), runs, state: log?.startAt === start.at ? log.runs || {} : {}, now}), sig = sigOf(runs);
    if (!p.msgs.length && log?.startAt === start.at && log.sig === sig && JSON.stringify(sorted(p.state)) === JSON.stringify(sorted(log.runs))) return {sent: 0, started: true};
    if (!await fs.commitDocs(env, [{path: `contests/${cid}/private/alerts`, set: {runs: p.state, sig, startAt: start.at}, updateTime: log?._updateTime || ''}])) continue;   // another phone's request got in first
    return {started: true, ...await send(env, fs, {...c, id: cid}, p.msgs, site, now)};
  }
  return {error: 'busy, try again'};
}
const sorted = v => (v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v);
// The line as the app shows it: fully checked-in runs, in schedule order.
async function lineOf(env, fs, cid, c, runs, now) {
  const here = runs.filter(r => r.state !== 'waiting' || (r.present && r.tech && !isLeft(r))), unpaid = [...new Set(here.filter(r => r.state === 'waiting' && !r.paid).map(r => r.uid))].slice(0, 15), free = new Set();
  const shown = await fs.getDoc(env, `contests/${cid}/live/schedule`);   // keeps the order the app shows
  for (const e of await Promise.all(unpaid.map(u => fs.getDoc(env, `contests/${cid}/entries/${u}`)))) if (e) slotList(e, c.classes, runs).forEach(s => { if (s.free) free.add(s.id); });
  const courses = c.courses || [], line = here.filter(r => r.state !== 'waiting' || r.paid || free.has(r.id));
  return planSchedule({now, courses, runs: line, minGap: Number(c.minGap ?? 2), cycle: cycleTimes(line, courses, Number(c.timeLimitSec) || 480), prev: shown?.rows}).rows;
}
const courseName = (c, id) => (c.courses || []).find(x => x.id === id)?.name || 'the course';
const phones = push => Object.values(push?.subs || {}).filter(s => s?.endpoint && s.keys?.p256dh && s.keys?.auth && /^https:\/\//.test(s.endpoint)).slice(0, 5);
async function send(env, fs, c, msgs, site, now) {
  let sent = 0, failed = 0; const book = {};
  const push = uid => (book[uid] = book[uid] || fs.getDoc(env, `contests/${c.id}/push/${uid}`).catch(() => null));
  await Promise.all(msgs.filter(m => m.run.uid).map(async m => {
    const t = alertText(m.kind, m.run, {ahead: m.ahead, course: courseName(c, m.run.courseId)}), msg = {...t, title: practiceTitle(c, t.title), tag: 'run-' + m.run.id, url: `${site}/#/c/${c.id}/schedule`};
    for (const s of phones(await push(m.run.uid))) { const st = await sendOne(env, s, msg).catch(() => 0); if (st >= 200 && st < 300) sent++; else failed++; }
  }));
  let staff = 0;
  for (const m of msgs.filter(m => m.kind === 'missed')) staff += await tellStaff(env, fs, c, LINE, m.run.uid, {...missedAlert(m.run, courseName(c, m.run.courseId)), tag: 'miss-' + m.run.id, url: `${site}/#/c/${c.id}/run`}, now).catch(() => 0);
  return {sent, failed, staff, alerts: msgs.map(m => m.kind)};
}
async function sendAgain(env, fs, cid, rid, site, now) {
  const [c, r, log] = await Promise.all([fs.getDoc(env, `contests/${cid}`), fs.getDoc(env, `contests/${cid}/runs/${rid}`), fs.getDoc(env, `contests/${cid}/private/alerts`)]);
  if (!c || !r) return {error: 'no such run'}; if (r.state !== 'called') return {sent: 0, error: 'run is not called'};
  const st = log?.runs?.[rid]; if (!st) return runAlerts(env, fs, cid, site, now);   // the first one never went out
  if (now - (st.upAt || 0) < AGAIN) return {sent: 0, soon: true};
  if (!await fs.commitDocs(env, [{path: `contests/${cid}/private/alerts`, set: {runs: {...log.runs, [rid]: {...st, upAt: now}}}, updateTime: log._updateTime}])) return {sent: 0, soon: true};
  return send(env, fs, {...c, id: cid}, [{run: {...r, courseId: r.courseId || (c.classes || []).find(k => k.id === r.classId)?.courseId}, kind: 'up', ahead: 0}], site, now);
}

// ---- once a minute ----
// The events to look at are kept in one small record, so an ordinary minute reads one document.
async function watch(env, fs, add, now) {
  const d = await fs.getDoc(env, WATCH), old = d?.events || {}, events = Object.fromEntries(Object.entries({...old, ...Object.fromEntries(Object.entries(add).map(([k, v]) => [k, Math.max(v, old[k] || 0)]))}).filter(([, until]) => until > now));
  if (JSON.stringify(sorted(events)) !== JSON.stringify(sorted(old))) await fs.commitDocs(env, [{path: WATCH, set: {events}, updateTime: d?._updateTime || ''}]);
}
// From the 10-minute job, which has every event at hand: note the ones whose contest starts soon.
export async function watchTick(env, fs, now, budget, cs) {
  const add = {};
  cs.forEach(c => { const w = startWindow(c, now + 15 * MIN) || startWindow(c, now); if (w) add[c.id] = w.until; });
  if (!Object.keys(add).length || budget.left < 2) return; budget.left -= 2; await watch(env, fs, add, now);
}
export async function alertsTick(env, fs, now = Date.now(), site = env.SITE_URL || 'https://events.minirockrumble.com') {
  if (!fs.hasSA(env) || !env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return;
  const events = (await fs.getDoc(env, WATCH))?.events || {};
  for (const cid of Object.keys(events).filter(k => events[k] > now).slice(0, 3)) try {
    const at = `contests/${cid}`, [start, log] = await Promise.all([fs.getDoc(env, `${at}/live/start`), fs.getDoc(env, `${at}/private/alerts`)]);
    if (start?.at && now - start.at < 24 * 60 * MIN) {
      const atLine = (await fs.queryIn(env, at, 'runs', 'state', ['called', 'running'])).filter(r => r.classId);
      if (!log || log.sig !== sigOf(atLine)) await runAlerts(env, fs, cid, site, now);
      if (contestStarted(start, atLine, now)) continue;
    }
    const c = await fs.getDoc(env, at), w = c && startWindow(c, now); if (!w || now < w.at - START_BEFORE || log?.startFor === w.at) continue;
    if (await fs.commitDocs(env, [{path: `${at}/private/alerts`, set: {startFor: w.at}, updateTime: log?._updateTime || ''}]))
      await tellStaff(env, fs, {...c, id: cid}, LINE, '', {title: 'Ready to start the contest?', body: `${String(c.name || 'Your event').slice(0, 80)}: tap to start it. The first drivers get their alerts then.`, tag: 'start-' + cid, url: `${site}/#/c/${cid}/run`}, now);
  } catch (e) { /* the next minute tries again */ }
}
