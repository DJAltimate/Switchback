// Who can't judge whom: a run can't start while a judge in a seat is its driver, the driver's family or their rival.
// Own and family runs: judges can't see drivers' full names, so an organizer's screen works them out (lib/judgebars.js)
// and saves contests/{cid}/judgeBars/all = {j: {judge uid: {run id: why}}, at}, which the event's judges and team read.
// Rivals: only the two rivals can read their rivals/ record, so each judge's own app passes on
// what the event needs, and nothing more:
//  - contests/{cid}/judgeRivals/{uid} = {uids, at}: who this judge can't score. The event's organizers and moderators
//    read it to plan the judges.
//  - seats/{course}.{seat}.cant = [run ids]: the runs on this course the seated judge can't score, so neither judge can
//    start the clock on one.
import {judgeBars, barWhy} from './lib/judgebars.js';
import {activeRivals, rivalPair, barredRuns} from './lib/rivals.js';
let G = {}, W = null;   // W = the signed-in judge at one event: {cid, uid, from, to, mine, saved, busy}
export function initJudgeBars(g) { G = g; }
const me = () => G.user?.uid, SEATS = ['lead', 'second'];

// Follow my own rivals while I'm at an event as a judge.
export function watchJudgeRivals(cid, unsubs) {
  if (!me()) return;
  const w = W = {cid, uid: me(), from: null, to: null, mine: [], saved: undefined, busy: false};
  const on = k => l => { if (W !== w) return; w[k] = l; if (!w.from || !w.to) return; w.mine = activeRivals([...w.from, ...w.to], w.uid); syncJudgeRivals(); G.swapBanner(); G.draw(G.ST.tab); };
  unsubs.push(() => { if (W === w) W = null; }, G.db.watchWhere('rivals', 'from', w.uid, on('from')), G.db.watchWhere('rivals', 'to', w.uid, on('to')));
}
const mineNow = () => W && W.cid === G.ST.cid && W.uid === me() ? W.mine : [];
const myRuns = co => barredRuns(G.runsNow(), co, mineNow());

// Save my list for the organizers, and mark the runs I can't judge on the seat I hold. Runs on every change to rivals, runs or seats.
export async function syncJudgeRivals() {
  const w = W; if (!w || w.busy || !w.from || !w.to || !G.ST.c || w.cid !== G.ST.cid) return;
  const seated = (G.ST.seats || []).flatMap(s => SEATS.filter(k => s[k]?.uid === w.uid).map(k => ({co: s.id, k, cant: s[k].cant || []})));
  if (!G.ST.judgeDoc && !seated.length) return;
  w.busy = true; let again = false;
  try {
    const p = `contests/${w.cid}/judgeRivals/${w.uid}`, key = w.mine.join();
    if (w.saved === undefined) w.saved = ((await G.db.get(p))?.uids || []).join();
    if (w.saved !== key) { await G.db.set(p, {uids: w.mine, at: Date.now()}, false); w.saved = key; again = true; }
    for (const {co, k, cant} of seated) {
      const want = myRuns(co); if (want.join() === cant.join()) continue;
      again = await G.db.guarded([`contests/${w.cid}/seats/${co}`], ([s]) => s?.[k]?.uid === w.uid ? {[k]: {...s[k], cant: want}} : 'moved') === true;
    }
  } catch (e) { again = false; console.warn('judge rivals', e?.code || e); } finally { w.busy = false; }
  if (again && W === w) syncJudgeRivals();   // something may have changed while saving
}

// Organizers' screens: may this judge score this run?
export const isRival = (judge, run) => !!judge && !!run && run.kid == null && rivalPair(G.ST.judgeRivals, G.samePerson, judge, run.uid);
// An organizer's screen (the one publishing the schedule) works out own and family runs and saves them.
export async function saveJudgeBars() {
  const T = G.ST; if (!T.c || !T.loaded.runs || !T.loaded.entries || !T.unlocked || T.judgeBars === undefined) return;
  const judges = [...T.unlocked.map(j => j.id), ...(T.seats || []).flatMap(s => SEATS.map(k => s[k]?.uid)), ...Object.values(T.live?.judges || {}).flat()].filter(Boolean);
  const j = judgeBars({judges, runs: T.runs, same: G.samePerson, nameOf: G.personName}), flat = o => JSON.stringify(Object.keys(o || {}).sort().map(u => [u, Object.entries(o[u]).sort()]));
  if (flat(j) !== flat(T.judgeBars?.j)) await G.db.set(`contests/${T.cid}/judgeBars/all`, {j, at: Date.now()}, false).catch(e => console.warn('judge bars', e?.code || e));
}

// Why I can't judge a run: 'own', 'kid' (on my registration), 'family', 'rival', or '' when I can.
export const myBar = r => !r ? '' : barWhy(G.ST.judgeBars?.j, me(), r) || (r.kid == null && mineNow().includes(r.uid) ? 'rival' : '');
// The run at the line or running on a course, if I can't judge it.
export function barAtLine(co) { return G.runsNow().find(r => r.courseId === co && ['called', 'running'].includes(r.state) && myBar(r)) || null; }
// Who in the seats can't judge this run: {me, name, why}, or null. seats: the course's seat doc.
export function barredSeat(run, seats, two) {
  for (const k of two ? SEATS : ['lead']) { const s = seats?.[k]; if (!s?.uid) continue;
    const mine = s.uid === me(), why = (mine ? myBar(run) : barWhy(G.ST.judgeBars?.j, s.uid, run)) || ((s.cant || []).includes(run.id) ? 'rival' : '');
    if (why) return {me: mine, name: s.name || 'The other judge', why}; }
  return null;
}
// My reason in words. Others are only told that a judge can't score the run, not why.
export const barReason = (why, run) => ({own: 'This is your own run, so you can\u2019t judge it.', kid: `${run.display} is on your registration, so you can\u2019t judge this run.`,
  family: `${run.display} has your last name, which counts as family, so you can\u2019t judge this run.`, rival: `You and ${run.display} are rivals, so you can\u2019t judge this run.`}[why]);
export const barMsg = (b, run) => b.me ? `${barReason(b.why, run)} Another judge has to take your seat first.`
  : `${b.name} can\u2019t judge ${run.display}. Another judge has to take that seat before this run can start.`;
