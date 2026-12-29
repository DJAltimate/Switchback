// Contest day flow: starting the contest, the driver's "I'm on my way", no-shows (swap, or can't find them), missed calls and
// drivers who left. The Worker sends the phone alerts (src/runalerts.js); this file tells it when the line changed.
// app.js passes in what it owns through G (live getters).
import {DEMO} from './lib/store.js';
import {ask} from './lib/ask.js';
import {blog} from './bugs.js';
import {dingDong} from './audio.js';
import {contestStarted, startWindow, isLeft, isMissing, answerOf, swapRuns, missRun} from './lib/runalerts.js';
import {isPractice} from './lib/practice.js';
import {runKid} from './lib/youth.js';
let G = {};
export function initRunFlow(g) { G = g; setInterval(tick, 1000); }
const now = () => G.now(), ST = () => G.ST, runs = () => G.runsNow(), runAt = id => `contests/${ST().cid}/runs/${id}`, byId = id => runs().find(r => r.id === id);
const course = id => (ST().c?.courses || []).find(x => x.id === id)?.name || 'the course', cls = id => (ST().c?.classes || []).find(k => k.id === id)?.name || '';
const first = r => runKid(r) || String(r?.display || 'The driver').trim().split(/\s+/)[0];
const seen = k => { try { return (JSON.parse(localStorage.getItem('sb_flow') || '[]')).includes(k); } catch (e) { return false; } };
const saw = k => { mem.add(k); try { localStorage.setItem('sb_flow', JSON.stringify([...JSON.parse(localStorage.getItem('sb_flow') || '[]').filter(x => x !== k), k].slice(-60))); } catch (e) {} };
const mem = new Set(), wasSeen = k => mem.has(k) || seen(k);   // mem: when the phone's storage is full
const say = ms => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s} second${s === 1 ? '' : 's'}` : `${Math.floor(s / 60)} minute${s < 120 ? '' : 's'}`; };
const ago = (at, before = '', after = ' ago') => `<span data-ago="${at}" data-b="${G.esc(before)}" data-e="${G.esc(after)}">${G.esc(before + say(now() - at) + after)}</span>`;

// ---- asking the server to look at the line ----
let pingT = null, pingAt = 0;
const mayPing = () => !!(ST().c && G.user && (ST().judgeDoc || G.TEAM()));
// Changes that can move the line. Calls and finished runs go right away; moves and check-in ticks wait for the next few.
const FAST = ['state', 'missed', 'swaps', 'left'], SLOW = ['seq', 'movedAt', 'present', 'paid', 'tech', 'courseId'];
function noticed(path, d) {
  const m = /^contests\/([^/]+)\/runs\//.exec(path); if (!m || m[1] !== ST().cid || !mayPing() || !started()) return;
  if (!d) return ping(400); if (d.state === 'running') return;   // starting the clock changes nobody's place
  const k = Object.keys(d); if (k.some(x => FAST.includes(x))) ping(400); else if (k.some(x => SLOW.includes(x))) ping(4000);
}
function ping(ms) { const at = Date.now() + ms; if (pingT && pingAt <= at) return; clearTimeout(pingT); pingAt = at; pingT = setTimeout(send, ms, ST().cid, 0); }
// The server reads the saved line, so this phone's own changes have to be saved first.
function send(cid, tries) {
  if (ST().cid !== cid) { pingT = null; return; }
  if ((G.db.pending() || !navigator.onLine) && tries < 20) { pingT = setTimeout(send, 500, cid, tries + 1); return; }
  pingT = null; post({}, cid);
}
async function post(extra, cid = ST().cid) {
  dispatchEvent(new CustomEvent('sb-alerts', {detail: {cid, ...extra}})); if (DEMO) return {};
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch('/api/run-alerts', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid, idToken: await G.db.idToken(), ...extra})}), j = await r.json().catch(() => ({}));
      if (j.alerts?.length || j.error) blog(`run alerts: ${j.error || j.alerts.join(', ')}`); if (r.status < 500 || r.status === 503) return j;
    } catch (e) {}
    await new Promise(ok => setTimeout(ok, 2500));
  }
  return null;   // the server's own check, once a minute, catches up
}
// Every way the app saves a run passes here, so no screen has to remember to ask.
export function watchWrites(db) {
  const {set, setQuiet, batch, guarded, del} = db, after = (p, f) => { Promise.resolve(p).then(f, () => {}); return p; };
  db.set = (p, d, m) => after(set.call(db, p, d, m), () => noticed(p, d));
  db.setQuiet = (p, d, m) => after(setQuiet.call(db, p, d, m), () => noticed(p, d));
  db.del = p => after(del.call(db, p), () => noticed(p));
  db.batch = (ops, w) => after(batch.call(db, ops, w), () => ops.forEach(o => noticed(o.path, o.update || o.set || o.fields)));
  db.guarded = (paths, fn) => { let out = null; return after(guarded.call(db, paths, docs => (out = fn(docs))), r => { if (r === true) (Array.isArray(out) ? out : [{path: paths[0], update: out}]).forEach(o => noticed(o.path, o.update)); }); };
}

// ---- starting the contest ----
export const started = () => contestStarted(ST().start, ST().allRuns || [], now());
const canStart = () => !!ST().c && (G.STAFF() || G.CAN(['calls', 'order']));
const unfinished = () => { const l = (ST().allRuns || []).filter(r => !isLeft(r)); return !l.length || l.some(r => r.state !== 'done'); };
const hm = at => new Date(at).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
const startBtn = () => '<button class="btn pri big rfstart" data-rf="start">Start the contest</button>';
// Where the Call button goes until then.
export const waitStart = () => started() ? '' : `<p class="note">${canStart() ? 'The contest hasn\u2019t started. Start it to call drivers.' : 'Waiting for the organizer to start the contest.'}</p>${canStart() ? startBtn() : ''}`;
const readyN = () => new Set(G.schedRows().filter(r => r.state === 'waiting').map(r => r.uid + '/' + (r.kid ?? ''))).size;
let starting = false;
async function startContest() {
  const st = ST(), c = st.c; if (!canStart() || started() || starting) return;
  const w = startWindow(c, now()), soon = startWindow(c, now() + 50 * 60e3);
  if (c.contestStart && !w && !soon && !isPractice(c) && await ask({title: 'Start the contest now?', message: `It isn\u2019t planned to start yet. Starting lets judges call drivers, and sends the first drivers on each course their phone alerts.`, input: false, ok: 'Start the contest'}) === null) return;
  starting = true; const who = {at: now(), by: G.user.uid, name: String(G.jName()).slice(0, 60)}, path = `contests/${st.cid}/live/start`;
  try {
    const r = await G.db.guarded([path], ([s]) => contestStarted(s, st.allRuns, now()) ? 'started' : who);
    if (r === true) { G.logAct('start', 'Started the contest'); post({start: true}, st.cid); dingDong(); G.toast('The contest is started. The first drivers on each course are getting their alerts.'); }
    else G.toast('The contest was already started.');
  } catch (e) { G.toast('Could not start the contest. Check the connection and try again.'); }
  starting = false; refresh(); redraw();
}
function planned() { const w = startWindow(ST().c, now()); if (!w) return ''; const d = w.at - now(); return `Planned for ${hm(w.at)}, ${d > 0 ? `in ${say(d + 59e3)}` : say(-d) + ' ago'}`; }
// The bar on top of the Manage pages until someone starts the contest. Run control always has it; the others from 10 minutes before.
function startBar() {
  const body = document.querySelector('#tabbody'), tab = ST().tab, manage = ['dash', 'checkin', 'run', 'scores', 'prizes', 'shine', 'setup'].includes(document.body.dataset.tab);
  let el = document.querySelector('#startbar');
  const want = body && manage && canStart() && !started() && unfinished() && ST().loaded?.runs && (tab === 'run' || startWindow(ST().c, now()));
  if (!want) { el?.remove(); return; }
  if (!el || el.nextElementSibling !== body) { el?.remove(); body.insertAdjacentHTML('beforebegin', `<div id="startbar" class="startbar"><b>Contest not started</b><div class="sub"></div>${startBtn()}</div>`); el = document.querySelector('#startbar'); }
  const t = planned() || 'Judges can call drivers once it\u2019s started.', s = el.querySelector('.sub'); if (s.textContent !== t) s.textContent = t;
}

// ---- the driver's answer ----
const myCalled = () => G.user ? runs().filter(r => r.state === 'called' && G.isMe(r.uid)) : [];
// Judges and the team see every answer (app.js watches them); a driver sees their own.
export function watchReplies() {
  const st = ST(); if (st.repliesAll) return; st.repW = st.repW || new Set();
  myCalled().filter(r => r.uid === G.user.uid && !st.repW.has(r.id)).forEach(r => { st.repW.add(r.id); G.unsubs.push(G.db.watch(`contests/${st.cid}/replies/${r.id}`, x => { if (st !== ST() || st.repliesAll) return; st.replies = [...(st.replies || []).filter(y => y.id !== r.id), ...(x ? [x] : [])]; refresh(); G.draw(st.tab); })); });
}
export function watchAllReplies(cid) {
  const st = ST(); if (st.repliesAll) return; st.repliesAll = true;
  G.unsubs.push(G.db.watch(`contests/${cid}/replies`, l => {
    if (st !== ST()) return;
    const old = st.replies; st.replies = l;
    if (old && G.judging() && l.some(x => { const r = byId(x.id); return answerOf(x, r) && answerOf(old.find(o => o.id === x.id), r) !== x.a && G.seated(r.courseId); })) { try { navigator.vibrate?.(150); } catch (e) {} }
    refresh(); G.draw(st.tab);
  }));
}
const replyTo = r => (ST().replies || []).find(x => x.id === r.id), answer = r => answerOf(replyTo(r), r);
async function reply(rid, a) {
  const r = byId(rid); if (!r || r.state !== 'called' || r.uid !== G.user?.uid) return refresh();
  const d = {uid: G.user.uid, a, at: now(), calledAt: r.calledAt};
  ST().replies = [...(ST().replies || []).filter(x => x.id !== rid), {id: rid, ...d}]; refresh(); G.draw(ST().tab);
  try { await G.db.set(`contests/${ST().cid}/replies/${rid}`, d, false); } catch (e) { if (byId(rid)?.state === 'called') { ST().replies = ST().replies.filter(x => x.id !== rid); G.toast('Your answer wasn\u2019t saved. Check the connection and try again.'); refresh(); G.draw(ST().tab); } }
}
const whoBit = r => runKid(r) ? `${runKid(r)}, your youth driver` : r.display;
const answerBtns = r => `<button class="btn pri big" data-rf="way" data-r="${r.id}">${runKid(r) ? 'We\u2019re on our way' : 'I\u2019m on my way'}</button><button class="btn two" data-rf="time" data-r="${r.id}">${runKid(r) ? 'We need a little more time' : 'I need a little more time'}</button><p class="sub">Asks the judge to let the next driver go first.</p>`;
// Under a called run on the driver's own "Your runs" card.
export function myAnswer(r) {
  if (r.state !== 'called' || r.uid !== G.user?.uid) return ''; const a = answer(r), we = !!runKid(r);
  if (a === 'way') return `<div class="rep yes">\u2713 You\u2019re on your way<small>The judges on ${G.esc(course(r.courseId))} can see it.</small></div>`;
  if (a === 'time') return `<div class="rep no">You asked for a little more time<small>The judges on ${G.esc(course(r.courseId))} can see it. Your run may be swapped with the next one.</small><button class="btn sm" data-rf="way" data-r="${r.id}">${we ? 'We\u2019re' : 'I\u2019m'} on ${we ? 'our' : 'my'} way now</button></div>`;
  return `<div class="rep no"><button class="btn pri sm" data-rf="way" data-r="${r.id}">${we ? 'We\u2019re on our way' : 'I\u2019m on my way'}</button> <button class="btn sm" data-rf="time" data-r="${r.id}">${we ? 'We need' : 'I need'} a little more time</button></div>`;
}
// What judges and Run control see about the driver at the line.
export function answerHTML(r) {
  const a = answer(r), x = replyTo(r), n = r.swaps || 0, times = n ? `<small>Swapped ${n === 1 ? 'once' : n + ' times'} already</small>` : '';
  if (a === 'way') return `<div class="rep yes">\u2713 ${G.esc(first(r))} is on the way<small>${ago(x.at, 'Answered ')}</small>${times}</div>`;
  if (a === 'time') { const nx = nextUp(r); return `<div class="rep no">${G.esc(first(r))} needs a little more time<small>${ago(x.at, 'Asked ')}${nx ? `. ${G.esc(first(nx))} can go first.` : '. Nobody else is ready to go first.'}</small>${times}${nx ? `<button class="btn pri sm" data-rf="swap" data-r="${r.id}" data-n="${nx.id}">Swap with ${G.esc(first(nx))}</button>` : ''}</div>`; }
  return `<div class="rep no">No answer yet<small>${ago(r.calledAt || now(), 'Called ')}</small>${times}<button class="btn sm" data-rf="again" data-r="${r.id}">Send the alert again</button></div>`;
}
async function again(b) {
  b.disabled = true; const j = await post({again: b.dataset.r}); b.disabled = false;
  G.toast(!j ? 'Couldn\u2019t reach the server. Try again.' : j.soon ? 'The alert just went out. Give it a few seconds.' : DEMO || j.sent ? 'Alert sent again.' : 'No phone got the alert. They may not have phone alerts on, so call their name.');
}

// ---- no-shows ----
// The driver who goes instead: the next one who is checked in and rested, and isn't the same person.
export function nextUp(run) { const o = G.queueNow().q.courses[run.courseId]; return o?.onDeck.find(x => x.id !== run.id && x.state === 'waiting' && x.uid + '/' + (x.kid ?? '') !== run.uid + '/' + (run.kid ?? '')) || null; }
let hush = 0;   // the phone that sent a driver back keeps its Undo in view before it is asked what to do
let modal = null;   // what someone opened: {kind: 'noshow' | 'left' | 'after', id}
export function noShow(rid) { modal = {kind: 'noshow', id: rid}; refresh(); }
// how: 'swap' = this run goes right after the next one; 'miss' = to the end of the line, and the organizer hears about it.
async function noShowDo(how, rid, nid) {
  const st = ST(), run = byId(rid), nx = nid ? byId(nid) : null; modal = null; if (!run || (how === 'swap' && !nx)) return refresh();
  const paths = [runAt(rid), ...(nx ? [runAt(nid)] : [])], snap = G.snapDocs(paths), t = now(), line = runs().filter(r => r.courseId === run.courseId);
  const busy = runs().some(x => x.courseId === run.courseId && x.id !== rid && (x.state === 'called' || x.state === 'running'));
  let res; try {
    res = await G.db.guarded(paths, ([r, n]) => {
      if (!r || r.state !== 'called' || r.calledAt !== run.calledAt) return 'moved'; const goes = n && n.state === 'waiting' && !n.left && !busy; if (how === 'swap' && !goes) return 'next';
      const a = how === 'swap' ? swapRuns(r, n, line, t).run : missRun(r, t);
      return [{path: paths[0], update: a}, ...(goes ? [{path: paths[1], update: {state: 'called', calledAt: t, missOpen: false}}] : [])];
    });
  } catch (e) { refresh(); return G.toast('Could not save that. Check the connection and try again.'); }
  if (res === true && how === 'miss') hush = Date.now() + 10e3;
  st.drawn = null; refresh(); redraw();
  if (res !== true) return G.toast(res === 'next' ? `${first(nx)} was just called or moved. Try again.` : `${first(run)}\u2019s run was already changed on another phone.`);
  const undo = () => G.restoreDocs(snap);
  if (how === 'swap') { if (G.TEAM()) G.logAct('noshow', `Swapped ${run.display} with ${nx.display}`); G.toast(`${nx.display} is called. ${run.display} runs right after.`, undo, 10000); }
  else { if (G.TEAM()) G.logAct('noshow', `${run.display} missed the call`); G.toast(`${run.display} is at the end of the line.${nx && !busy ? ` ${nx.display} is called.` : ''}`, undo, 10000); }
}

// ---- missed calls and drivers who left (organizers) ----
const canOrder = () => !!ST().c && G.CAN('order');
const setRuns = (ids, d) => G.db.batch(ids.map(id => ({path: runAt(id), update: d})));
const missedList = () => runs().filter(isMissing).sort((a, b) => (a.missedAt || 0) - (b.missedAt || 0));
const place = r => { const x = G.schedRows().find(y => y.id === r.id); return x?.start ? `, about ${hm(x.start)}` : ''; };
const th = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
const missedText = r => `${G.esc(course(r.courseId))} \u00b7 ${G.esc(cls(r.classId))}<br>Now at the end of the line${G.esc(place(r))}.${(r.missed || 0) > 1 ? `<br><b>This is the ${th(r.missed)} call missed.</b>` : ''}`;
const missedOpts = r => `<button class="opt a" data-rf="stay" data-r="${r.id}">Leave at the end</button><button class="opt" data-rf="after" data-r="${r.id}">Move up the line\u2026<small>Pick the driver ${G.esc(first(r))} should run after.</small></button><button class="opt" data-rf="left" data-r="${r.id}">Driver Left/Remove From Schedule<small>Can be put back later, at the end of the line.</small></button>`;
// On Run control: missed calls to decide, removing a driver who left, and putting one back.
export function flowCards() {
  if (!canOrder()) return '';
  const miss = missedList(), gone = runs().filter(isLeft), wait = runs().filter(r => r.state === 'waiting' && !r.left).sort((a, b) => a.display.localeCompare(b.display));
  const who = r => `<b>${G.esc(G.dn(r))}</b> <span class="sub">${G.esc(cls(r.classId))}</span>`;
  return miss.map(r => `<div class="card missed"><b>${G.esc(r.display)} missed the call</b><p class="sub">${missedText(r)}</p>${missedOpts(r)}</div>`).join('')
    + (wait.length || gone.length ? `<details class="card" id="leftcard" ${gone.length ? 'open' : ''}><summary><b>Driver Left/Remove From Schedule</b> <span class="sub">${gone.length ? `\u00b7 ${gone.length} run${gone.length > 1 ? 's' : ''} removed` : ''}</span></summary>
      ${gone.map(r => `<div class="deck row"><div class="grow">${who(r)}</div><button class="btn sm" data-rf="back" data-r="${r.id}">Put back at the end</button></div>`).join('')}
      ${wait.length ? `<div class="row wrap" style="margin-top:8px"><select id="leftpick" class="grow" aria-label="Driver who left"><option value="">Pick a driver who left\u2026</option>${wait.map(r => `<option value="${r.id}">${G.esc(r.display)}, ${G.esc(cls(r.classId))}</option>`).join('')}</select><button class="btn" data-rf="leftgo">Remove\u2026</button></div>` : ''}
      <p class="sub">Removed runs show as \u201cDid not run\u201d, with no score. The registration and payment stay as they are.</p></details>` : '');
}
async function leave(ids) {
  modal = null; const l = ids.map(byId).filter(r => r && r.state === 'waiting' && !r.left); if (!l.length) return refresh();
  const snap = G.snapDocs(l.map(r => runAt(r.id))); await setRuns(l.map(r => r.id), {left: true, leftAt: now(), missOpen: false}); redraw();
  const names = [...new Set(l.map(r => r.display))].join(', '); G.logAct('left', `Removed ${names} from the schedule (${l.length} run${l.length > 1 ? 's' : ''})`);
  G.toast(`${names} removed from the schedule.`, () => G.restoreDocs(snap), 10000);
}
async function putBack(id) { const r = byId(id); if (!r || !isLeft(r)) return; await setRuns([id], {left: false, seq: now(), pinOrder: false, missOpen: false}); G.logAct('left', `Put ${r.display} back on the schedule`); redraw(); G.toast(`${r.display} is back, at the end of the line.`); }
async function moveAfter(id, target) {
  modal = null; const r = byId(id); if (!r || r.state !== 'waiting') return refresh();
  const L = G.schedRows().filter(x => x.courseId === r.courseId && x.state === 'waiting' && x.id !== id);
  await setRuns([id], {missOpen: false}); if (L.length) await G.moveRun(id, target || L[0].id, !!target); redraw(); G.toast(`${r.display} runs ${target ? `after ${byId(target)?.display || 'that driver'}` : 'next'}.`);
}

// ---- pop-ups ----
// One at a time, worked out again whenever something changes, so a pop-up goes away by itself once it no longer fits.
function wanted() {
  const st = ST(), c = st.c; if (!c || !st.loaded?.runs || !G.user || document.body.classList.contains('tv')) return null;
  if (G.scoring()) { modal = null; return null; }   // never over a scorecard
  if (modal) { const r = byId(modal.id); if (r && r.state === (modal.kind === 'noshow' ? 'called' : 'waiting') && !r.left) return popup(modal.kind, r); modal = null; }
  const called = myCalled().find(r => r.uid === G.user.uid && !answer(r) && !wasSeen(`up:${r.id}:${r.calledAt}`)); if (called) return popup('up', called);
  const mine = runs().filter(r => r.uid === G.user.uid && r.state === 'waiting' && !r.left);
  const sw = mine.find(r => r.swapAt && now() - r.swapAt < 15 * 60e3 && !wasSeen(`sw:${r.id}:${r.swapAt}`)); if (sw) return popup('swapped', sw);
  const ms = mine.find(r => r.missOpen && r.missedAt && now() - r.missedAt < 60 * 60e3 && !wasSeen(`ms:${r.id}:${r.missedAt}`)); if (ms) return popup('mymiss', ms);
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return null;   // not while the organizer is typing
  if (canOrder() && Date.now() > hush) { const m = missedList().find(r => !wasSeen(`om:${r.id}:${r.missedAt}`)); if (m) return popup('missed', m); }
  const w = !started() && !starting && canStart() && unfinished() && !isPractice(c) && startWindow(c, now()); if (w && !wasSeen(`st:${st.cid}:${w.at}`)) return popup('start', {id: st.cid, calledAt: w.at});
  return null;
}
function popup(kind, r) {
  const e = G.esc, key = `${kind}:${r.id}:${r.calledAt || 0}`;
  if (kind === 'up') return {key, html: `<h2>${runKid(r) ? e(runKid(r)) + ' is up!' : 'You\u2019re up!'}</h2><p>${e(whoBit(r))} \u00b7 ${e(cls(r.classId))}</p><p><b>Go to ${e(course(r.courseId))} now.</b></p>${answerBtns(r)}`};
  if (kind === 'swapped') return {key, html: `<h2>${runKid(r) ? e(runKid(r)) + ' runs next' : 'You\u2019re next'}</h2><p>You swapped with ${e(String(r.swapWith || 'the next driver').replace(/\.$/, ''))}.</p><p><b>Be at ${e(course(r.courseId))} when that run ends.</b></p><button class="btn pri big" data-rf="ok" data-k="sw:${r.id}:${r.swapAt}">OK</button>`};
  if (kind === 'mymiss') return {key, html: `<h2>${runKid(r) ? e(runKid(r)) + ' missed the call' : 'You missed your call'}</h2><p>${e(cls(r.classId))} on ${e(course(r.courseId))} is now at the end of the line.</p><p><b>Please see the organizer.</b></p><button class="btn pri big" data-rf="ok" data-k="ms:${r.id}:${r.missedAt}">OK</button>`};
  if (kind === 'start') { const n = readyN(); return {key, html: `<h2>Ready to start?</h2><p data-planned></p><p>${n} driver${n === 1 ? ' is' : 's are'} ready to run.</p>${startBtn()}<button class="btn two" data-rf="ok" data-k="st:${r.id}:${r.calledAt}">Not yet</button><p class="sub">Starting lets judges call, and alerts the first drivers on each course.</p>`}; }
  if (kind === 'missed') return {key, left: true, html: `<h2>${e(r.display)} missed the call</h2><p>${missedText(r)}</p>${missedOpts(r)}<button class="btn two" data-rf="ok" data-k="om:${r.id}:${r.missedAt}">Decide later</button>`};
  if (kind === 'noshow') { const nx = nextUp(r), f = e(first(r)), g = nx && e(first(nx)), n = r.swaps || 0;
    return {key: key + (nx?.id || ''), left: true, html: `<h2>${f} isn\u2019t here?</h2><p>${nx ? `${e(nx.display)} is next and will be called now.` : 'Nobody else is ready to run right now.'}${n ? ` ${f} has swapped ${n === 1 ? 'once' : n + ' times'} already.` : ''}</p>
      ${nx ? `<button class="opt a" data-rf="swap" data-r="${r.id}" data-n="${nx.id}">Swap with ${g}<small>${f} runs right after ${g}. Nobody else moves.</small></button>` : ''}<button class="opt" data-rf="miss" data-r="${r.id}" data-n="${nx?.id || ''}">Can\u2019t find ${f}<small>${f} goes to the end of the line and the organizer gets an alert.</small></button><button class="opt" data-rf="close">Keep waiting</button>`}; }
  if (kind === 'after') { const L = G.schedRows().filter(x => x.courseId === r.courseId && x.state === 'waiting' && x.id !== r.id);
    return {key, left: true, html: `<h2>Move ${e(first(r))}</h2><p>${e(course(r.courseId))} \u00b7 ${e(cls(r.classId))}</p><button class="opt a" data-rf="moveto" data-r="${r.id}">First in line</button>${L.map(x => `<button class="opt" data-rf="moveto" data-r="${r.id}" data-n="${x.id}">After ${e(x.display)}<small>about ${e(hm(x.start))}</small></button>`).join('')}<button class="btn two" data-rf="close">Cancel</button>`}; }
  if (kind === 'left') { const same = x => (x.kid ?? '') === (r.kid ?? ''), L = runs().filter(x => x.uid === r.uid && x.state === 'waiting' && !x.left).sort((a, b) => same(b) - same(a)), others = L.some(x => !same(x));
    return {key, left: true, html: `<h2>Did ${e(first(r))} leave?</h2><p>Ticked runs come off the schedule and show as \u201cDid not run\u201d.${others ? ' Other drivers on the same registration are listed too.' : ''}</p>${L.map(x => `<label class="opt"><input type="checkbox" value="${x.id}" ${same(x) ? 'checked' : ''}> ${e(x.display)}<small>${e(cls(x.classId))} \u00b7 ${e(course(x.courseId))}</small></label>`).join('')}<button class="btn warn" data-rf="leave">Remove from schedule</button><button class="btn two" data-rf="close">Cancel</button>`}; }
  return null;
}
export function refresh() {
  let p = null; try { p = wanted(); } catch (e) { console.warn(e); }
  let el = document.querySelector('#rfm');
  if (!p) { el?.remove(); return; }
  if (!el && [...document.querySelectorAll('.modal')].some(m => !m.hidden)) return;   // another box is open: wait for it
  if (el?.dataset.key !== p.key) { el?.remove(); el = document.createElement('div'); el.id = 'rfm'; el.className = 'modal rfm'; el.dataset.key = p.key; el.innerHTML = `<div class="modalbox ${p.left ? 'l' : ''}" role="dialog" aria-modal="true">${p.html}</div>`; document.body.appendChild(el); }
  const t = el.querySelector('[data-planned]'); if (t) { const w = startWindow(ST().c, now()), d = w ? w.at - now() : 0, s = w ? `The contest ${d > 0 ? `starts at ${hm(w.at)}, in ${say(d + 59e3)}` : `was planned for ${hm(w.at)}`}.` : ''; if (t.textContent !== s) t.textContent = s; }
}
function redraw() { if (ST().c && ST().tab !== 'setup' && ST().tab !== 'register') { ST().drawn = null; G.draw(ST().tab); } }
let was = null;
function tick() {
  if (!ST().c) { document.querySelector('#rfm')?.remove(); return; }
  document.querySelectorAll('[data-ago]').forEach(el => { const t = el.dataset.b + say(now() - el.dataset.ago) + el.dataset.e; if (el.textContent !== t) el.textContent = t; });
  const s = ST().cid + started(); if (was !== null && was !== s && ['run', 'judge', 'live', 'info', 'schedule'].includes(ST().tab)) G.draw(ST().tab); was = s;
  startBar(); refresh();
}
export const flowChanged = () => { watchReplies(); startBar(); refresh(); };
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-rf]'); if (!b || b.disabled) return; const {rf, r, n, k} = b.dataset, open = kind => { modal = {kind, id: r}; document.querySelector('#rfm')?.remove(); refresh(); };
  if (rf === 'start') startContest();
  else if (rf === 'ok') { saw(k); refresh(); }
  else if (rf === 'close') { modal = null; refresh(); }
  else if (rf === 'way' || rf === 'time') reply(r, rf);
  else if (rf === 'again') again(b);
  else if (rf === 'swap' || rf === 'miss') { b.disabled = true; noShowDo(rf, r, n); }
  else if (!canOrder()) G.toast('Your organizer hasn\u2019t given you this job.');
  else if (rf === 'stay') setRuns([r], {missOpen: false}).then(redraw);
  else if (rf === 'after' || rf === 'left') open(rf);
  else if (rf === 'leftgo') { const v = document.querySelector('#leftpick')?.value; if (v) { modal = {kind: 'left', id: v}; refresh(); } else G.toast('Pick the driver first.'); }
  else if (rf === 'leave') leave([...document.querySelectorAll('#rfm input:checked')].map(x => x.value));
  else if (rf === 'back') putBack(r);
  else if (rf === 'moveto') moveAfter(r, n);
});
