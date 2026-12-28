// Publishing the live queue and schedule, and sending phone alerts when a driver's run moves.
// Moved out of app.js unchanged; app.js passes in what it owns through G (live getters).
import {DEMO} from './lib/store.js';
import {blog} from './bugs.js';
import {deckSnd} from './audio.js';
import {orderChanged} from './lib/schedule.js';
import {upAlert, soonAlert} from './lib/youth.js';
import {practiceTitle} from './lib/practice.js';
let G = {};
export function initPublish(g) { G = g; }
// ---- publishing, and phone alerts ----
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
  const key = JSON.stringify(rows.map(r => [r.id, r.courseId, r.state, r.present, r.judges, r.flags, Math.round(r.start / 60e3)]));
  if (key === pubKey && L?.dev === G.DEVICE && t - (L.ts || 0) < 45e3) return;
  pubBusy = true;
  try {
    const sent = {...(G.ST.sched?.sent || {})}, msgs = alertsFor(G.ST.sched?.rows || [], rows, sent);
    Object.keys(sent).forEach(k => { const id = k.split(':')[0]; if (!k.endsWith(':moved') && !rows.some(r => r.id === id)) delete sent[k]; });
    pubKey = key;
    await G.db.set(`contests/${G.ST.cid}/live/schedule`, {rows, names, sent, at: t, pub: {dev: G.DEVICE, ts: t}}, false);
    if (msgs.length) sendPush(msgs);
  } catch (e) { blog('schedule publish failed: ' + (e.message || e)); console.warn('schedule publish failed', e); } finally { pubBusy = false; }
}
// Who needs a phone alert: their run was called, they're 2 or fewer runs away, or their place in line changed.
function alertsFor(prev, next, sent) {
  const msgs = [], t = G.now(), course = id => (G.ST.c.courses || []).find(x => x.id === id)?.name || 'the course';
  next.forEach((r, i) => {
    if (!r.uid) return;
    if (r.state === 'called') { if ((G.ST.runs || []).find(x => x.id === r.id)?.upSent) sent[r.id + ':up'] = sent[r.id + ':up'] || t; if (!sent[r.id + ':up']) { sent[r.id + ':up'] = t; msgs.push({uid: r.uid, ...upAlert(r, course(r.courseId)), tag: 'run-' + r.id}); } return; }
    if (r.state !== 'waiting') return;
    const ahead = next.slice(0, i).filter(x => x.courseId === r.courseId).length;
    if (r.present && ahead <= 2 && !sent[r.id + ':soon']) { sent[r.id + ':soon'] = t; msgs.push({uid: r.uid, ...soonAlert(r, ahead, course(r.courseId)), tag: 'run-' + r.id}); return; }
    if (prev.length && orderChanged(prev, next, r.id) && t - (sent[r.uid + ':moved'] || 0) > 120e3) {
      sent[r.uid + ':moved'] = t;
      msgs.push({uid: r.uid, title: 'Your run order changed', body: `${r.display}: now #${ahead + 1} on ${course(r.courseId)}, about ${G.fmtClock(r.start)}.`, tag: 'order-' + r.uid});
    }
  });
  return msgs;
}
async function sendPush(msgs) {
  msgs.forEach(m => blog(`phone alert: ${m.title} (${m.uid.slice(-6)})`));
  if (DEMO) return;
  msgs = msgs.map(m => ({...m, title: practiceTitle(G.ST.c, m.title)}));
  try { await fetch('/api/push', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: G.ST.cid, idToken: await G.db.idToken(), msgs: msgs.slice(0, 60)})}); } catch (e) {}
}
// A new published schedule: redraw, update judges' seat prompts, and tell this driver if their place changed.
function schedArrived(prev, s) {
  if (G.user && prev?.rows && s?.rows && s.pub?.dev !== G.DEVICE) {
    const moved = s.rows.filter(r => G.isMe(r.uid) && r.state === 'waiting' && orderChanged(prev.rows, s.rows, r.id));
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
