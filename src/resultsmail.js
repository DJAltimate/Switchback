// The results and prizes email (public/lib/resultsmail.js decides who gets what).
//   POST /api/results-email {cid, idToken, mode}:
//     'test'    a winner's and a non-winner's email, sent to the organizer who asked;
//     'send'    everyone's. On a contest day before 6 PM they are held until then (holdUntil); again: true sends a second time;
//     'cancel'  stops emails that are held.
//   resultsTick (cron, every 10 minutes) sends what is due and carries on with anything a run couldn't finish: the
//   email plan's daily limit was reached, or there were more phone alerts than one run may send.
// Every class with scores must be marked final. That is checked again at sending time, with that moment's winners and
// prizes, so a class reopened while the emails are held keeps them waiting.
// contests/{cid}/private/resultsMail is what the sender goes by: {state: held|sending|sent|cancelled, sendAt, at, lock,
//   emailed: [entry ids], alerted: [entry ids], again}. The event's public resultsMail {state, sendAt, at, n, of, wait, err,
//   more, sentAt} is a copy for organizers' screens and for the cron to find events with something to send.
import {fromFirestore} from './confirm.js';
import {hasSA, getDoc, listDocs, patchDoc} from './gfs.js';
import {withEmails} from '../public/lib/contacts.js';
import {sendOne} from './push.js';
import {mailPlan, personEmail, holdUntil, awardLabel, winKey} from '../public/lib/resultsmail.js';
import {practiceTitle} from '../public/lib/practice.js';
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
const base = env => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/`;
const BATCH = 100, LOCK = 3 * 60e3, GIVE_UP = 3 * 864e5;
const privPath = cid => `contests/${cid}/private/resultsMail`;
const mailOn = env => !!(env.RESEND_API_KEY && env.MAIL_FROM);

async function load(env, cid, use = () => true) {
  use(7); const p = 'contests/' + cid;
  const [c, entries, runs, scores, prizes, codes, contacts] = await Promise.all([getDoc(env, p), ...['entries', 'runs', 'scores', 'prizes', 'prizeCodes', 'contacts'].map(x => listDocs(env, `${p}/${x}`))]);
  return {c, entries: withEmails(entries, contacts), runs, scores, prizes, codes: Object.fromEntries(codes.map(k => [k.id, k]))};
}
async function post(env, msgs, key) {
  const r = await fetch('https://api.resend.com/emails/batch', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json', ...(key ? {'idempotency-key': key} : {})}, body: JSON.stringify(msgs)});
  if (r.ok) return '';
  const t = await r.text();
  if (r.status === 409 && t.includes('invalid_idempotent_request')) return '';   // this batch already went out; only saving that failed
  return r.status === 429 && t.includes('quota') ? 'limit' : `Email service said ${r.status}: ${t.slice(0, 160)}`;
}
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');

export async function onResultsEmail({request, env}) {
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const {cid, idToken, again} = b || {}, mode = b?.mode || (b?.test ? 'test' : 'send'), site = new URL(request.url).origin, now = Date.now();
  if (!/^[\w-]{1,80}$/.test(cid || '') || !idToken || !['test', 'send', 'cancel'].includes(mode)) return json({error: 'bad request'}, 400);
  // Only this event's organizers and admins can read this document, so reading it with the caller's sign-in is the check.
  const who = await fetch(base(env) + privPath(cid), {headers: {authorization: 'Bearer ' + idToken}});
  if (!who.ok && who.status !== 404) return json({error: 'organizers only'}, 403);
  if (!hasSA(env)) return json({error: 'The service account is not set up (GOOGLE_SA_KEY).'}, 503);
  if (!mailOn(env)) return json({error: 'Email is not set up (RESEND_API_KEY, MAIL_FROM).'}, 503);
  try {
    const m = await getDoc(env, privPath(cid));
    if (mode === 'cancel') {
      if (m?.state !== 'held' || m.lock > now) return json({error: 'These emails are already going out.'}, 409);
      try { await patchDoc(env, privPath(cid), {state: 'cancelled'}, {updateTime: m._updateTime}); } catch (e) { return json({error: 'These emails are already going out.'}, 409); }
      await patchDoc(env, 'contests/' + cid, {resultsMail: {state: 'cancelled', at: now}});
      return json({cancelled: true});
    }
    const d = await load(env, cid), plan = mailPlan(d);
    if (!d.c) return json({error: 'no such event'}, 404);
    if (mode === 'test') {
      let me = ''; try { me = fromToken(idToken).email || ''; } catch (e) {}
      const pick = [plan.winners[0], plan.others[0]].filter(Boolean); if (!me || !pick.length) return json({error: 'Nobody with an email has finished a run yet.'}, 409);
      const err = await post(env, pick.map(g => { const e = personEmail(d, g, site); return {from: env.MAIL_FROM, to: [me], subject: '[Test] ' + e.subject, html: e.html}; }));
      return err ? json({error: limitText(err)}, 502) : json({sent: pick.length, test: true});
    }
    if (m && ['held', 'sending'].includes(m.state)) return json({error: 'These emails are already on their way.'}, 409);
    if (m?.state === 'sent' && !again) return json({error: 'These emails were already sent.'}, 409);
    if (plan.notFinal.length) return json({error: 'Mark these classes final first: ' + plan.notFinal.join(', ')}, 409);
    if (!plan.people.length) return json({error: 'Nobody with an email has finished a run yet.'}, 409);
    const sendAt = holdUntil(d.c, now) || now, held = sendAt > now;
    try { await patchDoc(env, privPath(cid), {state: held ? 'held' : 'sending', sendAt, at: now, lock: 0, emailed: [], alerted: [], again: !!again}, m ? {updateTime: m._updateTime} : {exists: false}); }
    catch (e) { return json({error: 'Someone else just sent these.'}, 409); }
    await patchDoc(env, 'contests/' + cid, {resultsMail: {state: held ? 'held' : 'sending', sendAt, at: now, n: 0, of: plan.people.length}});
    if (held) return json({held: true, sendAt, of: plan.people.length});
    const out = await sendOut(env, cid, site, now, {left: 23});   // what this request has left of its 50 outside calls
    return json({sent: out.n || 0, of: plan.people.length, error: out.err ? limitText(out.err) : ''});
  } catch (e) { return json({error: e.message}, 500); }
}
const fromToken = t => JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
const limitText = e => e === 'limit' ? 'Today’s email limit is used up.' : e;

// Sends one event's emails that are due, as far as this run's budget goes. Returns {n (sent so far), err, more}.
async function sendOut(env, cid, site, now, budget) {
  const use = n => { budget.left -= n; return budget.left >= 0; }, path = 'contests/' + cid;
  use(1); const m = await getDoc(env, privPath(cid));
  if (!m || !['held', 'sending'].includes(m.state)) { use(1); await patchDoc(env, path, {resultsMail: {state: m?.state || 'cancelled', at: m?.at || now, ...(m?.sentAt ? {sentAt: m.sentAt} : {}), n: m?.emailed?.length || 0}}); return {}; }
  if (m.sendAt > now || m.lock > now) return {};
  const d = await load(env, cid, use), plan = mailPlan(d), was = d.c?.resultsMail || {}; if (!d.c) return {};
  const show = {state: 'sending', sendAt: m.sendAt, at: m.at, n: m.emailed?.length || 0, of: plan.people.length};
  if (now - m.sendAt > GIVE_UP) {
    use(2); await patchDoc(env, privPath(cid), {state: 'cancelled'}, {updateTime: m._updateTime});
    await patchDoc(env, path, {resultsMail: {...show, state: 'cancelled', err: was.err || was.wait || 'stopped'}}); return {};
  }
  if (plan.notFinal.length) {
    const wait = plan.notFinal.join(', ');
    if (was.wait !== wait) { use(1); await patchDoc(env, path, {resultsMail: {...show, state: m.state, wait}}); }
    return {n: show.n, wait};
  }
  // Take the job. If a cancel or another run got in since it was read, this fails and nothing is sent.
  use(1); try { await patchDoc(env, privPath(cid), {state: 'sending', lock: now + LOCK}, {updateTime: m._updateTime}); } catch (e) { return {}; }
  const emailed = [...(m.emailed || [])], alerted = [...(m.alerted || [])]; let err = '';
  while (!err) {
    const batch = plan.people.filter(g => !emailed.includes(g.id)).slice(0, BATCH); if (!batch.length || budget.left < 6) break;
    use(1); err = await post(env, batch.map(g => ({from: env.MAIL_FROM, to: [g.email], ...personEmail(d, g, site)})), `results-${cid}-${m.at}-${await hash(batch.map(g => g.id).join())}`).catch(e => 'Could not reach the email service: ' + e.message);
    if (err) break;
    emailed.push(...batch.map(g => g.id));
    use(1); await patchDoc(env, privPath(cid), {emailed});
    // Their prizes count as sent, so a prize email for late changes goes only to new winners.
    const ps = batch.flatMap(g => g.prizes);
    if (ps.length && use(1)) await patchDoc(env, path, {prizeNotified: Object.fromEntries(ps.map(p => [p.id, now])), prizeNotifiedTo: Object.fromEntries(ps.map(p => [p.id, winKey(p.winner)]))},
      {mask: ps.flatMap(p => ['prizeNotified.' + p.id, 'prizeNotifiedTo.' + p.id])});
  }
  // Winners with phone alerts on get one too (not when sending a second time).
  const pushOn = !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) && !m.again, todo = pushOn ? plan.winners.filter(g => emailed.includes(g.id) && !alerted.includes(g.id)) : [];
  let left = todo.length;
  if (todo.length && budget.left >= 4) {
    use(1); const pushes = await listDocs(env, path + '/push').catch(() => []);
    for (const g of todo) {
      const subs = g.uids.flatMap(u => Object.values(pushes.find(x => x.id === u)?.subs || {})).filter(s => s?.endpoint && /^https:\/\//.test(s.endpoint)).slice(0, 3);
      if (budget.left - subs.length < 2) break;
      use(subs.length);
      for (const s of subs) { try { await sendOne(env, s, {title: practiceTitle(d.c, `You won ${awardLabel(d.c, g.prizes[0])}!`), body: `${g.prizes.map(p => p.title).join(' + ').slice(0, 120)}. Tap to see your prize.`, tag: 'prize-' + cid, url: `${site}/#/me`}); } catch (e) {} }
      alerted.push(g.id); left--;
    }
  }
  const all = plan.people.every(g => emailed.includes(g.id)), done = all && !left, sentAt = all ? was.sentAt || now : 0;
  use(2); await patchDoc(env, privPath(cid), {state: done ? 'sent' : 'sending', lock: 0, emailed, alerted, ...(sentAt ? {sentAt} : {})});
  await patchDoc(env, path, {resultsMail: {...show, state: all ? 'sent' : 'sending', n: emailed.length, ...(sentAt ? {sentAt} : {}), ...(err ? {err} : {}), ...(all && !done ? {more: true} : {})}});
  return {n: emailed.length, err, more: !done};
}

export async function resultsTick(env, now = Date.now(), budget = {left: 42}) {
  const site = env.SITE_URL || 'https://events.minirockrumble.com', out = [];
  if (!mailOn(env)) return out;
  budget.left -= 2; const cs = await listDocs(env, 'contests');   // the sign-in token and the list
  for (const c of cs.filter(c => (['held', 'sending'].includes(c.resultsMail?.state) || c.resultsMail?.more) && c.resultsMail.sendAt <= now)) {
    if (budget.left < 17) break;
    try { out.push({id: c.id, ...await sendOut(env, c.id, site, now, budget)}); } catch (e) { out.push({id: c.id, err: e.message}); }
  }
  return out;
}
