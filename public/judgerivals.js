// Rivals can't judge each other. Only the two rivals can read their rivals/ record, so each judge's own app passes on
// what the event needs, and nothing more:
//  - contests/{cid}/judgeRivals/{uid} = {uids, at}: who this judge can't score. The event's organizers and moderators
//    read it to plan the judges.
//  - seats/{course}.{seat}.cant = [run ids]: the runs on this course the seated judge can't score, so neither judge can
//    start the clock on one.
import {activeRivals, rivalPair, barredRuns} from './lib/rivals.js';
let G = {}, W = null;   // W = the signed-in judge at one event: {cid, uid, from, to, mine, saved, busy}
export function initJudgeRivals(g) { G = g; }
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
// The run at the line or running on a course, if I can't judge it.
export function rivalAtLine(co) { const ids = myRuns(co); return G.runsNow().find(r => ids.includes(r.id) && r.state !== 'waiting') || null; }
export const isMyRival = r => !!r && r.kid == null && mineNow().includes(r.uid);
// Who in the seats can't judge this run: {me, name}, or null. seats: the course's seat doc.
export function rivalSeat(run, seats, two) {
  for (const k of two ? SEATS : ['lead']) { const s = seats?.[k]; if (!s?.uid) continue;
    if (s.uid === me() ? isMyRival(run) || (s.cant || []).includes(run.id) : (s.cant || []).includes(run.id)) return {me: s.uid === me(), name: s.name || 'The other judge'}; }
  return null;
}
export const rivalMsg = (b, run) => b.me ? `You and ${run.display} are rivals, so you can\u2019t judge this run. Another judge has to take your seat first.`
  : `${b.name} can\u2019t judge ${run.display}. Another judge has to take that seat before this run can start.`;
