// Run control tab: the queue on each course, calling and starting runs, judges on duty.
// Moved out of app.js unchanged; app.js passes in what it owns through G (live getters).
import {truckSnap} from './lib/fit.js';
import {DEMO} from './lib/store.js';
import {blog} from './bugs.js';
import {deriveQueue} from './lib/queue.js';
import {paint} from './lib/paint.js';
import {checksHTML} from './devcheck.js';
import {schedHTML, notReady, rosterStatus, judgeRoster} from './schedtable.js';
import {ckList, entryById, slotById} from './checkin.js';
import {deckSnd, reliefAlert} from './audio.js';
import {ask} from './lib/ask.js';
import {barredSeat, barMsg} from './judgebars.js';
import {runName} from './lib/runmatch.js';
import {slotWho, kidName, nick, carKey} from './lib/youth.js';
let G = {};
export function initRunControl(g) { G = g; }
// ---------- run control (admin) ----------
// A driver's name with their car number in front, when they have one: "#12 Alex R."
const dn = x => (x?.carNumber ? '#' + x.carNumber + ' ' : '') + (x?.display || '');
const runsNow = () => G.ST.runs.map(r => ({...r, courseId: r.courseId || (G.ST.c.classes.find(k => k.id === r.classId) || {}).courseId}));
function queueNow() {
  const c = G.ST.c;
  const runs = runsNow();
  // Anyone who can judge: checked-in volunteers, plus anyone who unlocked the Judge tab with the PIN (standby).
  const vols = G.ST.entries.filter(e => e.present && e.judge && e.judge !== 'no').map(e => ({uid: e.id, name: e.name, tag: 'volunteer', pending: runs.filter(r => r.uid === e.id && r.state === 'waiting').length}));
  (G.ST.unlocked || []).forEach(j => { const v = vols.find(x => x.uid === j.id); if (v) v.tag = G.seatCourse(j.id) ? 'seated' : 'standby';
    else vols.push({uid: j.id, name: j.name || (j.email || 'Judge').split('@')[0], tag: G.seatCourse(j.id) ? 'seated' : 'standby', pending: runs.filter(r => r.uid === j.id && r.state === 'waiting').length}); });
  const rank = G.schedRank();
  return {runs, q: deriveQueue({runs, courses: c.courses || [], judges: G.dutyMap(), volunteers: vols, deckSize: c.deckSize || 2, requireTech: !!c.requireTech, rank, ok: G.callable()}), vols};
}
function runControl() {
  const c = G.ST.c, {q, vols} = queueNow(), nm = uid => (G.ST.entries.find(e => e.id === uid) || {}).name || (G.ST.seats || []).flatMap(x => [x.lead, x.second]).find(x => x?.uid === uid)?.name || (G.ST.unlocked || []).find(j => j.id === uid)?.name || 'Judge', cls = id => (c.classes.find(k => k.id === id) || {}).name || '';
  const judges = G.ST.live?.judges || {};
  const deckKey = (c.courses || []).map(co => q.courses[co.id].onDeck[0]?.id || '').join('|'), alertKey = q.alerts.map(a => a.courseId + a.uid).sort().join('|');
  if (G.ST.rcInit) { if (deckKey !== G.ST.prevDeck && deckKey.replace(/\|/g, '')) deckSnd(); if (alertKey && alertKey !== G.ST.prevAlert) reliefAlert(); }
  G.ST.rcInit = true; G.ST.prevDeck = deckKey; G.ST.prevAlert = alertKey;
  const view = G.ST.rcView || (() => { try { return localStorage.getItem('sb_rcview'); } catch (e) { return null; } })() || 'courses';
  const seg = `<div class="seg"><button class="${view === 'courses' ? 'on' : ''}" data-a="rcview" data-v="courses">Courses</button><button class="${view === 'schedule' ? 'on' : ''}" data-a="rcview" data-v="schedule">Full schedule</button></div>`;
  if (view === 'schedule') { paint(G.$('#tabbody'), seg + checksHTML() + judgeRoster(q.courses, true) + notReady() + schedHTML(G.schedRows(), true) + '<p class="sub">Drag \u2807 (or use \u25b2\u25bc) to move a run in its course\u2019s line. A judge you pick stays with the run unless they go off duty, take a break, or would be judging family or a rival; the schedule then picks someone else.</p>'); return; }
  paint(G.$('#tabbody'), seg + checksHTML() + (q.alerts.length ? q.alerts.map(a => `<div class="note"><b>${G.esc(nm(a.uid))}</b> is judging ${G.esc(c.courses.find(x => x.id === a.courseId).name)} but is ${a.reason}. Relieve them. Suggested: ${q.replacements.slice(0, 3).map(v => `<button class="btn sm" data-a="swap" data-c="${a.courseId}" data-u="${a.uid}" data-n="${v.uid}">${G.esc(v.name)}</button>`).join(' ') || 'no free volunteer present'} <button class="btn sm warn" data-a="relieve" data-c="${a.courseId}" data-u="${a.uid}">Just remove</button></div>`).join('') : '')
  + c.courses.map(co => { const o = q.courses[co.id], bar = o.called && barredSeat(o.called, G.seatDoc(co.id), G.TWO());
    return `<div class="course"><h3>${G.esc(co.name)}</h3>
    <div class="sub">Now running</div>${o.running ? `<div class="now">${G.esc(o.running.display)}</div><div class="sub">${G.esc(cls(o.running.classId))}</div><button class="btn ok" data-a="st" data-r="${o.running.id}" data-v="done">End run (no score)</button> <button class="btn warn" data-a="st" data-r="${o.running.id}" data-v="back">Back to line</button>` : '<div class="muted">Nobody</div>'}
    <div class="sub" style="margin-top:10px">Called to the line</div>${o.called ? `<div class="now">${G.esc(dn(o.called))}</div><div class="sub">${G.esc(cls(o.called.classId))}</div>${bar ? `<p class="note">${G.esc(barMsg(bar, o.called))}</p>` : ''}${G.seatDoc(co.id).lead?.uid ? `<span class="note">${G.esc(G.leadFirst(co.id))} starts this run from the judge screen.</span>` : `<button class="btn pri" data-a="rcstart" data-r="${o.called.id}">Start run</button>`} <button class="btn warn" data-a="st" data-r="${o.called.id}" data-v="back">No-show (to back)</button>${noShowTimer(o.called)}` : '<div class="muted">Nobody</div>'}
    <div class="sub" style="margin-top:10px">On deck (${o.waitingCount} waiting)</div>
    ${o.onDeck.map((r, i) => `<div class="deck row"><div class="grow"><b>${G.esc(dn(r))}</b> <span class="sub">${G.esc(cls(r.classId))}</span></div>${i === 0 && !o.called && !o.running ? `<button class="btn pri sm" data-a="st" data-r="${r.id}" data-v="called">Call</button>` : ''}<button class="btn sm" data-a="st" data-r="${r.id}" data-v="back">To back</button></div>`).join('') || '<div class="muted">Nobody ready. Check people in and tick tech.</div>'}
    ${G.TWO() ? `<div class="sub" style="margin-top:10px">Scoring seats</div><div class="row"><span class="pill">Lead: ${G.esc(G.seatDoc(co.id).lead?.name || 'open')}</span><span class="pill">Second: ${G.esc(G.seatDoc(co.id).second?.name || 'open')}</span>${G.seatDoc(co.id).lead || G.seatDoc(co.id).second ? `<button class="btn sm" data-a="clearseat" data-c="${co.id}">Clear seats</button>` : ''}</div>` : ''}
    <div class="sub" style="margin-top:10px">Judges on duty</div>
    <div class="row">${(G.dutyMap()[co.id] || []).map(u => `<span class="pill js-${rosterStatus(u, q.courses).key}">${G.esc(nm(u))} <button class="rm" data-a="relieve" data-c="${co.id}" data-u="${u}">✕</button></span>`).join('') || '<span class="muted">None</span>'}
    <select data-a="addj" data-c="${co.id}"><option value="">+ add judge</option>${vols.filter(v => !(G.dutyMap()[co.id] || []).includes(v.uid)).map(v => `<option value="${v.uid}">${G.esc(v.name)} (${v.tag})</option>`).join('')}</select></div></div>`; }).join('')
    + judgeRoster(q.courses, false)
    + '<p class="sub">Judges score on the Judge tab. "End run (no score)" skips scoring; you can add a score later under Scores.</p>');
}
// Tech can change which truck an entry runs (a parent swapping trucks between kids on the day).
// Choices: the trucks this registrant registered, plus "another number".
function entryTrucks(e) {
  const m = new Map(); Object.values(e.carsFor || {}).forEach(o => Object.values(o).forEach(c => { if (c?.id) m.set(c.id, c); })); Object.values(e.cars || {}).forEach(c => { if (c?.id && !m.has(c.id)) m.set(c.id, c); });
  return [...m.values()];
}
function truckPick(e, s) {
  const cur = G.runCar(e, s), run = s.run.uid ? s.run : null, num = run ? run.carNumber : cur.carNumber, id = run ? run.carId : cur.carId, list = entryTrucks(e);
  const lab = c => `${c.number ? '#' + c.number + ' ' : ''}${c.name || 'Truck'}`;
  return `<div class="sub truckpick">Truck <select data-a="truck" data-id="${G.esc(e.id)}" data-s="${G.esc(s.id)}">${list.map(c => `<option value="${G.esc(c.id)}" ${c.id === id ? 'selected' : ''}>${G.esc(lab(c))}</option>`).join('')}
    ${!id ? `<option value="" selected>${num ? '#' + G.esc(num) : 'None picked'}</option>` : ''}<option value="_other">Another number\u2026</option></select></div>`;
}
async function setTruck(t) {
  const e = entryById(t.dataset.id), s = slotById(e, t.dataset.s); if (!e || !s) return;
  let c;
  if (t.value === '_other') { const n = await ask({title: 'Car number', message: `Number of the truck for ${s.label} in ${s.k.name}`, placeholder: 'e.g. 42', ok: 'Use this number'}); if (n === null) { ckList(); return; } c = {id: '', name: '', number: String(n).replace(/[^\w-]/g, '').slice(0, 4)}; }
  else c = entryTrucks(e).find(x => x.id === t.value) || {id: '', name: '', number: e.carNumber || ''};
  c = {...c, ...truckSnap(c), moved: !!c.moved, allowed: false};   // a merge save would keep the last truck's
  const key = carKey(slotWho(e, s.k.id, s.i));
  await G.db.set(`contests/${G.ST.cid}/entries/${e.id}`, {carsFor: {[s.k.id]: {[key]: c}}});
  await G.patchRun({...e, carsFor: {...(e.carsFor || {}), [s.k.id]: {...(e.carsFor?.[s.k.id] || {}), [key]: c}}}, s, {carId: c.id || '', carName: c.name || '', carNumber: String(c.number || e.carNumber || '')});
  G.toast(`${s.label}, ${s.k.name}: ${c.number ? '#' + c.number + ' ' : ''}${c.name || 'truck'} set.`);
}
// Youth drivers at check-in: names only if the parent consented (staff can fill or fix them at the table).
function kidNamesHTML(e) {
  const n = Number(e.young) || 0; if (!n || !e.self) return '';
  if (!e.kidConsent) return `<div class="sub">Youth drivers: ${Array.from({length: n}, (_, j) => `Youth Driver ${j + 1}`).join(', ')} <span class="muted">(no name consent, so no names)</span></div>`;
  return `<details class="ans"><summary>Youth driver names (${Array.from({length: n}, (_, j) => G.esc(kidName(e, j))).join(', ')})</summary><p class="sub">First name or nickname only. The parent agreed to show these.</p>
    ${Array.from({length: n}, (_, j) => `<div class="row kidnick"><span>Youth Driver ${j + 1}</span><input type="text" maxlength="20" data-a="kidname" data-id="${G.esc(e.id)}" data-j="${j}" value="${G.esc(nick(e.kidNames?.[j]))}" placeholder="First name or nickname" autocomplete="off"></div>`).join('')}</details>`;
}
async function saveKidName(t) {
  const e = entryById(t.dataset.id); if (!e?.kidConsent) return;
  const names = Array.from({length: Number(e.young) || 0}, (_, j) => nick(e.kidNames?.[j])); names[Number(t.dataset.j)] = nick(t.value);
  await G.db.set(`contests/${G.ST.cid}/entries/${e.id}`, {kidNames: names});
  const ee = {...e, kidNames: names};   // runs already made for this driver show the new name too
  for (const s of G.slotsFor(ee).filter(s => s.kid === Number(t.dataset.j) && s.run.uid)) await G.db.set(`contests/${G.ST.cid}/runs/${s.id}`, {display: runName(ee, s.kid), kid: s.kid});
  G.toast('Name saved.');
}
// Entry fees collected from one driver: recorded payments when there are any (never more than their fees), else the Paid boxes.
const collectedOf = (e, fees, ticked) => (e.payments || []).length ? Math.min(fees, (e.payments || []).reduce((a, p) => a + (Number(p.amount) || 0), 0)) : ticked;
// No-show timer: counts down from when a driver is called (Setup \u2192 Check-in \u2192 No-show timer).
const noShowMs = () => G.ST.c?.noShow?.on ? Math.max(1, Number(G.ST.c.noShow.mins) || 3) * 60e3 : 0;
function noShowTimer(r) {
  const ms = noShowMs(); if (!ms || !r.calledAt) return '';
  return `<div class="nstimer" data-until="${r.calledAt + ms}"></div>`;
}
function tickNoShow() {
  document.querySelectorAll('.nstimer[data-until]').forEach(el => {
    const left = Number(el.dataset.until) - G.now(), late = left <= 0, s = Math.ceil(Math.abs(left) / 1000);
    const t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    el.classList.toggle('late', late);
    el.textContent = late ? `No-show: ${t} over the time to reach the line` : `${t} to reach the line`;
  });
}
setInterval(tickNoShow, 1000);
async function setState(rid, v) {
  const r = G.ST.runs.find(x => x.id === rid), p = `contests/${G.ST.cid}/runs/${rid}`;
  if (v === 'back') return G.db.set(p, {state: 'waiting', seq: Date.now(), skips: (r.skips || 0) + 1, upSent: null});
  const ts = {called: 'calledAt', running: 'startedAt', done: 'finishedAt'}[v];
  return G.db.set(p, {state: v, [ts]: Date.now(), ...(v === 'called' ? {upSent: null} : {})});
}
// A judge just called a driver: ask the server to send their "You're up!" alert now. Judges can't read drivers'
// phone addresses themselves, and an organizer's screen (which otherwise sends it) may not be open.
// Call a driver to the line. Only the run the button was drawn for, only while it is still waiting, and only when
// nobody else is at the line or running on that course: a second tap, or a second judge tapping a Call button that the
// schedule had just moved on to the next driver, must not put two drivers at the line.
async function callRun(btn) {
  const rid = btn.dataset.r, r = runsNow().find(x => x.id === rid); if (!r || btn.disabled) return;
  const busy = runsNow().find(x => x.courseId === r.courseId && x.id !== rid && (x.state === 'called' || x.state === 'running'));
  if (busy) { G.toast(`${dn(busy)} is already ${busy.state === 'running' ? 'running' : 'at the line'} on this course.`); G.ST.drawn = null; return G.draw(G.ST.tab); }
  if (r.state !== 'waiting') { G.toast(`${dn(r)} is already ${r.state === 'running' ? 'running' : 'at the line'}.`); return; }
  btn.disabled = true;
  let res;
  try { res = await G.db.guarded([`contests/${G.ST.cid}/runs/${rid}`], ([run]) => !run ? 'gone' : run.state !== 'waiting' ? 'not waiting' : {state: 'called', calledAt: Date.now(), upSent: null}); }
  catch (e) { btn.disabled = false; return G.toast('Could not call the driver. Check the connection and try again.'); }
  if (res !== true) { G.toast(`${dn(r)} was already called.`); G.ST.drawn = null; return G.draw(G.ST.tab); }
  pushCalled(rid);
}
// After a no-show: call the next driver on deck for that course, if nobody else is at the line or running there.
// Returns {run, snap} (snap = the next run as it was, for undo), or null when nobody was called.
async function callNextAfter(gone) {
  const {q} = queueNow(), o = q.courses[gone.courseId]; if (!o) return null;
  const busy = runsNow().some(x => x.courseId === gone.courseId && x.id !== gone.id && (x.state === 'called' || x.state === 'running'));
  const run = o.onDeck.find(x => x.id !== gone.id && x.state === 'waiting'); if (busy || !run) return null;
  const path = `contests/${G.ST.cid}/runs/${run.id}`, snap = G.snapDocs([path])[0];
  let res; try { res = await G.db.guarded([path], ([r]) => !r ? 'gone' : r.state !== 'waiting' ? 'not waiting' : {state: 'called', calledAt: Date.now(), upSent: null}); } catch (e) { return null; }
  if (res !== true) return null;
  pushCalled(run.id);
  return {run, snap};
}
async function pushCalled(rid, again = true) {
  if (DEMO || !G.user) return;
  try {
    const r = await fetch('/api/push/called', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: G.ST.cid, idToken: await G.db.idToken(), runId: rid})});
    if (r.status === 409 && again) setTimeout(() => pushCalled(rid, false), 2500);
    else if (r.ok) { const j = await r.json().catch(() => ({})); if (j.sent) blog(`phone alert: You're up (run ${rid.slice(-6)})`); }
  } catch (e) {}
}
async function judgeEdit(cid, fn) { const j = JSON.parse(JSON.stringify(G.ST.live?.judges || {})); fn(j); await G.db.set(`contests/${G.ST.cid}/live/state`, {judges: j}, false); }

export {dn, runsNow, queueNow, runControl, truckPick, setTruck, kidNamesHTML, saveKidName, collectedOf, noShowTimer, setState, callRun, callNextAfter, pushCalled, judgeEdit};
