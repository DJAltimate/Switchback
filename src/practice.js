// Practice events (public/lib/practice.js), the parts that need the service account.
//   POST /api/practice {cid, action: 'reset' | 'delete', idToken}   admins only, and only for a practice event:
//       reset clears registrations, runs, scores and results and keeps the setup, judges, invite link and who joined;
//       delete removes the event and everything in it.
//   cron (every 10 min): deletes practice events 30 days after they closed, and moves the closing time when the real
//       event's date changes, so a practice never runs into the real contest.
import {hasSA, getDoc, listDocs, patchDoc, commit, namesUnder} from './gfs.js';
import {isAdmin} from './jobs.js';
import {isPractice, practiceEnd, practiceDel, clearedByReset, PLAYED, PLAYED_PRIZE} from '../public/lib/practice.js';
import {regFields, eventStart} from '../public/lib/regwindow.js';
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
const PER = 400;   // Firestore takes up to 500 changes at once

const drop = async (env, paths) => { for (let i = 0; i < paths.length; i += PER) await commit(env, paths.slice(i, i + PER).map(p => ({del: p}))); };
export async function resetPractice(env, cid) {
  const at = `contests/${cid}/`;
  // The event first: an organizer's open screen works the winners and totals out again from what it says.
  await patchDoc(env, `contests/${cid}`, {}, {remove: PLAYED});
  const gone = clearedByReset((await namesUnder(env, `contests/${cid}`)).map(p => p.slice(at.length)));
  await drop(env, gone.map(p => at + p));
  const won = (await listDocs(env, at + 'prizes')).filter(p => PLAYED_PRIZE.some(k => k in p));
  await commit(env, won.map(p => ({patch: at + 'prizes/' + p.id, remove: PLAYED_PRIZE})));
  return {cleared: gone.length};
}
export async function deletePractice(env, cid) {
  const all = await namesUnder(env, `contests/${cid}`); await drop(env, all);
  await drop(env, [`contests/${cid}`]);   // last, so a delete that stops halfway is finished by the next try
  return {deleted: all.length + 1};
}
export async function onPractice({request, env}) {
  let b; try { b = await request.json(); } catch (e) { return json({error: 'bad request'}, 400); }
  const {cid, action, idToken} = b || {};
  if (!/^[\w-]{1,80}$/.test(cid || '') || !['reset', 'delete'].includes(action) || !idToken) return json({error: 'bad request'}, 400);
  if (!hasSA(env)) return json({error: 'service account not set up (GOOGLE_SA_KEY)'}, 503);
  try {
    if (!await isAdmin(env, idToken)) return json({error: 'admins only'}, 403);
    // Never a real event, whatever is asked.
    const c = await getDoc(env, `contests/${cid}`); if (!c) return json({error: 'no such event'}, 404); if (!isPractice(c)) return json({error: 'not a practice event'}, 400);
    return json(await (action === 'reset' ? resetPractice : deletePractice)(env, cid));
  } catch (e) { return json({error: e.message}, 500); }
}
export async function practiceTick(env, now, budget, cs) {
  const out = {deleted: [], moved: []};
  for (const c of cs.filter(isPractice)) {
    if (now >= Number(c.practice.del || 0)) { if (budget.left < 12) break; budget.left -= 12; await deletePractice(env, c.id); out.deleted.push(c.id); continue; }
    const real = cs.find(x => x.id === c.practice.of && !isPractice(x)), day = eventStart(c); if (!real || !day || eventStart(real) <= day || now >= c.practice.end) continue;
    const end = practiceEnd(real, day); if (end === c.practice.end || budget.left < 2) continue;
    budget.left--; const practice = {...c.practice, end, del: practiceDel(end)};
    await patchDoc(env, `contests/${c.id}`, {practice, regUntil: regFields({...c, practice}).regUntil}, {updateTime: c._updateTime}).then(() => out.moved.push(c.id), () => {});
  }
  return out;
}
