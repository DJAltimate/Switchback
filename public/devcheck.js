// Pre-event device check (sound, screen, connection, clock on every judge phone and the TV) and practice runs.
// Moved out of app.js unchanged; app.js passes in what it owns through G (live getters).
import {calcTotal, fmtTime} from './lib/scoring.js';
import {usesGates, gateCount, blankGates, markGate, setGate, finishGates, gateCounts, gateLine, touchButton, tally, BONUS_TOUCH, OTHER_BONUS, courseStops, stops, stopDone} from './lib/gates.js';
import {gateBarHTML, isGateButton, showGate, bonusTap, chipAt} from './gates.js';
import {bonusAfter, bonusButton, fitAfter, setAfter, madeAfter, finishLabel} from './lib/finish.js';
import {afterRowsHTML} from './finish.js';
import {BUILD} from './build.js';
import {paint} from './lib/paint.js';
import {isIOS, standalone} from './push.js';
import {audio, unlockAudio, beepLow, beepHigh, clink, buzzerEnd} from './audio.js';
let G = {};
export function initDevCheck(g) { G = g; }
// ---------- pre-event device check ----------
// One screen that checks a judge phone or the TV before the first run, and reports to Run control.
const CHK = {};
function checkTab() {
  const body = G.$('#tabbody'), row = (k, label, help) => { const r = CHK[k]; return `<div class="chk ${r ? (r.ok ? 'ok' : r.warn ? 'warn' : 'bad') : ''}"><b>${r ? (r.ok ? '\u2713' : r.warn ? '!' : '\u2715') : '\u2022'}</b><div class="grow"><div><b>${label}</b></div><div class="sub">${r ? G.esc(r.msg) : help}</div></div></div>`; };
  const all = ['version', 'net', 'clock', 'wake', 'sound'], done = all.every(k => CHK[k]), ready = done && all.every(k => CHK[k].ok || CHK[k].warn);
  paint(body, `<div class="card"><h2>Device check</h2><p class="sub">Run this on every judge phone and the TV before the first run.</p>
    ${row('version', 'Newest version', 'Is this the latest Switchback?')}${row('net', 'Connection', 'Online, and how fast the database answers')}${row('clock', 'Clock', 'Matches the server, so both judges\u2019 timers agree')}
    ${row('wake', 'Screen stays awake', 'The screen won\u2019t dim or lock during runs')}${row('sound', 'Sound', 'Loud enough to hear the countdown')}
    ${CHK.sound?.ask ? '<div class="note">Did you hear the countdown clearly? <button class="btn sm pri" data-a="chkheard" data-v="1">Yes</button> <button class="btn sm" data-a="chkheard" data-v="0">No</button></div>' : ''}
    ${row('alerts', 'Phone alerts (optional)', 'Only needed for drivers')}${row('home', 'Home-screen app (optional)', 'Full screen on iPhone')}
    <p><button class="btn pri big" data-a="chkrun">${done ? 'Check again' : 'Start the check'}</button></p>
    ${done ? (ready ? '<div class="good"><h3>\u2713 Ready for the event</h3></div>' : '<div class="note"><b>Fix the items marked \u2715, then check again.</b></div>') : ''}</div>`);
}
async function runChecks() {
  for (const k in CHK) delete CHK[k]; checkTab();
  // 1. version
  try { const t = await (await fetch('build.js?v=' + Date.now(), {cache: 'no-store'})).text(), m = /BUILD = '([^']+)'/.exec(t); CHK.version = m?.[1] === BUILD ? {ok: true, msg: 'Up to date (' + BUILD + ')'} : {ok: false, msg: 'A newer version is out: reload the page'}; } catch (e) { CHK.version = {ok: false, msg: 'Couldn\u2019t check: ' + e.message}; }
  checkTab();
  // 2-3. connection and clock (one server round trip does both)
  if (!navigator.onLine) { CHK.net = {ok: false, msg: 'Offline. Connect to Wi-Fi or turn on mobile data.'}; CHK.clock = {ok: false, msg: 'Needs a connection'}; }
  else { const t0 = performance.now(); await G.syncClock(); const ms = Math.round(performance.now() - t0);
    CHK.net = G.CLOCK_RTT != null ? (G.CLOCK_RTT < 800 ? {ok: true, msg: `Online \u00b7 database answers in ${G.CLOCK_RTT} ms`} : {warn: true, msg: `Slow (${G.CLOCK_RTT} ms). Move closer to Wi-Fi or use mobile data.`}) : {ok: false, msg: `Couldn\u2019t reach the database (${ms} ms)`};
    CHK.clock = G.CLOCK_RTT != null && G.CLOCK_RTT < 1500 ? {ok: true, msg: `Matches the server (adjusted ${Math.abs(Math.round(G.OFFSET))} ms ${G.OFFSET >= 0 ? 'behind' : 'ahead'})`} : {ok: false, msg: 'Couldn\u2019t match the server clock. Check the connection and try again.'}; }
  checkTab();
  // 4. wake lock
  await G.wake(true); CHK.wake = G.wl ? {ok: true, msg: 'Will stay on while Switchback is open'} : ('wakeLock' in navigator ? {ok: false, msg: 'Not allowed. In Settings, set Auto-Lock to Never during the event.'} : {warn: true, msg: 'This browser can\u2019t keep the screen on. Set Auto-Lock to Never in Settings.'});
  // 5. sound (needs the tap that started this)
  unlockAudio(); const a = audio(); if (!a) CHK.sound = {ok: false, msg: 'This browser can\u2019t play sound'};
  else { for (let n = 0; n < 3; n++) beepLow(n); beepHigh(3); CHK.sound = {ask: true, warn: true, msg: 'Playing 3, 2, 1, GO\u2026 turn the volume all the way up and the ring/silent switch off'}; }
  // 6-7. optional
  CHK.alerts = !('Notification' in window) ? {warn: true, msg: 'Not available here'} : Notification.permission === 'granted' ? {ok: true, msg: 'Allowed'} : {warn: true, msg: 'Not turned on (drivers do this on the Schedule tab)'};
  CHK.home = standalone() ? {ok: true, msg: 'Opened from the home screen'} : {warn: true, msg: isIOS ? 'Share \u2192 Add to Home Screen gives full screen' : 'Running in the browser'};
  checkTab(); saveCheck();
}
function saveCheck() {
  if (!G.user || !G.ST.cid) return;
  const items = Object.fromEntries(Object.entries(CHK).map(([k, v]) => [k, v.ok ? 'ok' : v.warn ? 'warn' : 'bad']));
  const ok = ['version', 'net', 'clock', 'wake', 'sound'].every(k => CHK[k] && (CHK[k].ok || (CHK[k].warn && !CHK[k].ask)));
  const dev = (isIOS ? 'iPhone/iPad' : /Android/.test(navigator.userAgent) ? 'Android' : /Mac/.test(navigator.userAgent) ? 'Mac' : /Windows/.test(navigator.userAgent) ? 'Windows' : 'Device') + (standalone() ? ' app' : '');
  G.db.set(`contests/${G.ST.cid}/checks/${G.user.uid}_${G.DEVICE}`, {uid: G.user.uid, name: G.jName(), device: dev, ok, items, offsetMs: Math.round(G.OFFSET), at: Date.now()}, false).catch(() => {});
}
function checksHTML() {
  const today = (G.ST.checks || []).filter(c => Date.now() - c.at < 16 * 3600e3).sort((a, b) => b.at - a.at); if (!today.length) return '';
  return `<details class="card"><summary><b>Device checks</b> <span class="sub">${today.filter(c => c.ok).length} of ${today.length} ready</span></summary>${today.map(c => `<div class="deck row"><span>${c.ok ? '\u2705' : '\u26a0\ufe0f'}</span><div class="grow">${G.esc(c.name)} <span class="sub">${G.esc(c.device)} \u00b7 ${new Date(c.at).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})}</span></div><span class="sub">${Object.entries(c.items || {}).filter(([, v]) => v === 'bad').map(([k]) => k).join(', ')}</span></div>`).join('')}</details>`;
}

// ---------- practice runs ----------
// A pretend driver, run entirely on this phone: countdown, timer, scoring, finish and signature. Nothing is saved.
let P = null, ptmr = null;
function practiceTab() {
  const c = G.ST.c, body = G.$('#tabbody'), btns = c.scoreButtons || [], byGate = P?.gates != null, lim = (c.timeLimitSec || 480) * 1000;
  clearInterval(ptmr); body.classList.add('judgev');
  if (!P) P = {phase: 'ready', counts: {}, classId: c.classes?.[0]?.id || '', timedOut: false};
  const t = calcTotal({...G.rulesOf(), buttons: btns, counts: P.counts, timedOut: P.timedOut, pointOut: false});
  const touchId = touchButton(btns)?.id, hasStops = byGate && stops(P.gates).length > 0;
  const el = () => P.phase === 'running' ? (P.fin ? P.stop : G.now()) - P.start : P.stop ? P.stop - P.start : 0;
  const head = `<div class="note practice"><b>Practice run</b>: nothing is saved. <button class="btn sm" data-a="pexit">Leave practice</button></div>`;
  if (P.phase === 'ready') body.innerHTML = head + `<div class="card"><h2>Practice Driver</h2><label class="f">Class</label><select id="pcls">${(c.classes || []).map(k => `<option value="${k.id}" ${k.id === P.classId ? 'selected' : ''}>${G.esc(k.name)}</option>`).join('')}</select>
    <p class="sub">Try the whole run: start, count with the buttons, stop the clock, then have someone sign.</p><button class="btn pri big" data-a="pstart">Start run and timer</button></div>`;
  else if (P.phase === 'countdown') { body.innerHTML = head + `<div class="cdown"><div class="cdn" id="pcd">3</div><p>Get ready\u2026</p></div>`;
    ptmr = setInterval(() => { const left = P.go - G.now(); if (left <= 0) { P.phase = 'running'; P.start = P.go; practiceTab(); return; } const g = G.$('#pcd'); if (g) g.textContent = Math.ceil(left / 1000); }, 50); }
  else if (P.phase === 'bonus') body.innerHTML = head + `<div class="card"><div class="jtimer" id="ptime">${fmtTime(el())}</div><div class="jtotal">${t.total} pts</div><div class="finmsg"><b>Course run is over</b><span>The time is final. Penalties don\u2019t count now, only the bonus.</span></div>
    ${afterRowsHTML(P.after, btns, false)}<button class="btn pri big" data-a="pdone">Review score</button></div>`;
  else if (P.phase === 'running' || P.phase === 'done') {
    body.innerHTML = head + `<div class="card"><div class="row"><b class="grow">Practice Driver</b><span class="sub">${G.esc((c.classes.find(k => k.id === P.classId) || {}).name || '')}</span></div>
      <div class="jtimer" id="ptime">${fmtTime(el())}</div><div class="jtotal">${t.total} pts</div>
      ${byGate ? (P.phase === 'running' ? gateBarHTML(P, true, btns) : `<p>${G.esc(gateLine(P.gates))}</p>`) : ''}${btns.filter(b => !byGate || !isGateButton(btns, b) || (b.id === touchId && bonusButton(btns) && !hasStops)).map(b => `<div class="row" style="justify-content:space-between;padding:8px 0;border-top:1px dashed var(--line)"><div class="grow"><b>${G.esc(byGate && b.id === touchId ? BONUS_TOUCH : hasStops && b.id === bonusButton(btns)?.id ? OTHER_BONUS : b.label)}</b><div class="sub">${b.pts >= 0 ? '+' : ''}${b.pts} per tap</div></div><span class="step"><button class="jb" data-a="pm" data-b="${b.id}" ${P.phase === 'done' ? 'disabled' : ''}>\u2212</button><b style="font:800 32px var(--head);min-width:34px;text-align:center">${(P.counts[b.id] || 0) - ownCount(b.id)}</b><button class="jb" data-a="pp" data-b="${b.id}" ${P.phase === 'done' ? 'disabled' : ''}>+</button></span></div>`).join('')}
      ${P.phase === 'running' ? `<label class="f"><input type="checkbox" id="pto" ${P.timedOut ? 'checked' : ''}> Timed out</label><button class="btn pri big" data-a="pstop">${P.fin ? 'Review score' : byGate ? 'Stopped early' : G.esc(finishLabel({two: false, lead: true, n: bonusAfter(c), timedOut: P.timedOut}))}</button>`
        : `<div class="good"><h3>${t.total} pts \u00b7 ${fmtTime(P.stop - P.start)}</h3><p>Now the driver signs:</p></div><canvas id="sigpad" class="sigpad"></canvas>
           <div class="row"><button class="btn" data-a="pclear">Clear</button><button class="btn pri" data-a="pagain">Practice again</button></div>`}</div>`;
    if (P.phase === 'done') G.sigPad(G.$('#sigpad'));
    if (byGate && P.phase === 'running') showGate(P);
    if (P.phase === 'running') ptmr = setInterval(() => { const g = G.$('#ptime'), e = el(); if (g) g.textContent = fmtTime(e); if (e >= lim && !P.timedOut) { P.timedOut = true; buzzerEnd(); practiceTab(); } }, 100);
  }
}
// What the gates themselves put on a count.
const ownCount = id => { const btns = G.ST.c.scoreButtons; return !P.gates ? 0 : id === touchButton(btns)?.id ? tally(P.gates).touched : id === bonusButton(btns)?.id ? tally(P.gates).made : 0; };
function practiceClick(a, t) {
  if (!P) return false;
  if (a === 'gsel') { const v = chipAt(t); P.gsel = P.gsel === v ? null : v; practiceTab(); return true; }
  if (a === 'gbonus') { const from = P.gates; P.gates = bonusTap(P.gates, t); if (P.gsel != null && stopDone(stops(P.gates)[Number(t.dataset.k)])) P.gsel = null;
    P.counts = gateCounts(P.counts, P.gates, G.ST.c.scoreButtons, from); clink(0, t.dataset.v === 'redo'); practiceTab(); return true; }
  if (['gmark', 'gfin', 'gunfin'].includes(a)) {
    const i = Number(t.dataset.i), v = t.dataset.v, from = P.gates;
    if (a === 'gmark') P.gates = v === '.' ? setGate(P.gates, i, v) : markGate(P.gates, i, v);
    else if (a === 'gfin') { P.was = P.gates; P.gates = finishGates(P.gates); P.fin = true; P.stop = G.now(); const n = bonusAfter(G.ST.c); if (n) { P.after = fitAfter('', n); P.phase = 'bonus'; } }
    else { P.gates = P.was || P.gates; P.fin = false; P.start += G.now() - P.stop; }
    P.gsel = null; P.counts = gateCounts(P.counts, P.gates, G.ST.c.scoreButtons, from); clink(0, a === 'gunfin'); practiceTab(); return true; }
  if (a === 'pstart') { P.classId = G.$('#pcls')?.value || P.classId;
    { const c = G.ST.c, co = (c.courses || []).find(x => x.id === (c.classes || []).find(k => k.id === P.classId)?.courseId); if (usesGates(c, co)) P.gates = blankGates(gateCount(co), courseStops(co, c.scoreButtons)); } unlockAudio(); P.phase = 'countdown'; P.go = G.now() + 3000; for (let n = 0; n < 3; n++) beepLow(n); beepHigh(3); practiceTab(); return true; }
  if (a === 'pp' || a === 'pm') { const b = t.dataset.b; P.counts[b] = Math.max(ownCount(b), (P.counts[b] || 0) + (a === 'pp' ? 1 : -1)); clink(0, a === 'pm'); practiceTab(); return true; }
  if (a === 'pstop') { P.timedOut = !!G.$('#pto')?.checked || P.timedOut; if (!P.fin) P.stop = G.now(); const n = P.gates ? 0 : bonusAfter(G.ST.c); P.after = fitAfter('', n); P.phase = n ? 'bonus' : 'done'; practiceTab(); return true; }
  if (a === 'bmark') { const b = bonusButton(G.ST.c.scoreButtons).id, was = madeAfter(P.after); P.after = setAfter(P.after, Number(t.dataset.i), t.dataset.v); P.counts[b] = Math.max(0, (P.counts[b] || 0) + madeAfter(P.after) - was); clink(0); practiceTab(); return true; }
  if (a === 'pdone') { P.phase = 'done'; practiceTab(); return true; }
  if (a === 'pclear') { practiceTab(); return true; }
  if (a === 'pagain') { P = null; practiceTab(); return true; }
  if (a === 'pexit') { P = null; clearInterval(ptmr); location.hash = `#/c/${G.ST.cid}/judge`; return true; }
  return false;
}

export {CHK, checkTab, runChecks, saveCheck, checksHTML, practiceTab, practiceClick};
