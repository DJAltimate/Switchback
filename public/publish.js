// Publishing the live queue and schedule. The Worker sends the run alerts (src/runalerts.js); sendPush here is for other news.
// Moved out of app.js unchanged; app.js passes in what it owns through G (live getters).
import {DEMO} from './lib/store.js';
import {blog} from './bugs.js';
import {deckSnd} from './audio.js';
import {practiceTitle} from './lib/practice.js';
let G = {};
export function initPublish(g) { G = g; }
// ---- publishing ----
let pubT = null, pubKey = '', pubBusy = false;
function publishSoon() { if (!G.ST.c || !G.TEAM() || pubT) return; pubT = setTimeout(() => { pubT = null; publishSched(); }, 1200); }   // at most once per 1.2 s, however often the screen redraws
setInterval(() => { if (G.ST.c && G.TEAM() && !document.hidden) publishSched(); }, 20e3);
async function publishSched() {
  if (pubBusy || !G.ST.c || !G.TEAM() || !G.user || document.hidden || !G.ST.loaded.runs) return;
  const L = G.ST.sched?.pub, t = G.now();
  if (L && L.dev !== G.DEVICE && t - (L.ts || 0) < 50e3) return;   // another organizer's screen is keeping the schedule
  G.saveJudgeBars();
  const rows = G.schedRows(), names = {};
  rows.forEach(r => (r.judges || []).forEach(u => { if (u) names[u] = G.shortName(G.personName(u)); }));
  const key = JSON.stringify(rows.map(r => [r.id, r.seq, r.movedAt, r.courseId, r.state, r.present, r.judges, r.flags, Math.round(r.start / 60e3)]));
  if (key === pubKey && L?.dev === G.DEVICE && t - (L.ts || 0) < 45e3) return;
  pubBusy = true;
  try {
    pubKey = key;
    await G.db.set(`contests/${G.ST.cid}/live/schedule`, {rows, names, at: t, pub: {dev: G.DEVICE, ts: t}}, false);
  } catch (e) { blog('schedule publish failed: ' + (e.message || e)); console.warn('schedule publish failed', e); } finally { pubBusy = false; }
}
async function sendPush(msgs) {
  msgs.forEach(m => blog(`phone alert: ${m.title} (${m.uid.slice(-6)})`));
  if (DEMO) return;
  msgs = msgs.map(m => ({...m, title: practiceTitle(G.ST.c, m.title)}));
  try { await fetch('/api/push', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: G.ST.cid, idToken: await G.db.idToken(), msgs: msgs.slice(0, 60)})}); } catch (e) {}
}
// Two or more places later in line, or on another course: the driver should know. Moving up isn't news until they're nearly up.
function laterNow(prev, rows, r) {
  const was = prev.find(x => x.id === r.id); if (!was || was.state !== 'waiting' || !G.started()) return false;
  const pos = (l, x) => l.filter(y => y.courseId === x.courseId).indexOf(x);
  return was.courseId !== r.courseId || pos(rows, r) >= pos(prev, was) + 2;
}
// A new published schedule: redraw, update judges' seat prompts, and tell this driver if their place changed.
function schedArrived(prev, s) {
  if (G.user && prev?.rows && s?.rows && s.pub?.dev !== G.DEVICE) {
    const moved = s.rows.filter(r => G.isMe(r.uid) && r.state === 'waiting' && laterNow(prev.rows, s.rows, r));
    if (moved.length) {
      const r = moved[0], ahead = s.rows.slice(0, s.rows.indexOf(r)).filter(x => x.courseId === r.courseId).length;
      deckSnd(); try { navigator.vibrate?.([200, 100, 200]); } catch (e) {}
      G.toast(`Your run order changed: ${r.display} is now #${ahead + 1}, about ${G.fmtClock(r.start)}. See the Schedule tab.`, null, 9000);
    }
  }
  G.swapBanner();
  if (['schedule', 'run'].includes(G.ST.tab) && !G.ST.dragging) G.draw(G.ST.tab);
}

export {publishSoon, sendPush, schedArrived};
