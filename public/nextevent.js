// "Your next event" at the top of Home: the soonest event the signed-in driver is entered in, with their classes, what
// they owe, their check-in code and the schedule. Home shows first; this fills in when it has loaded, then stays live.
import {upcoming, pickNext, entered, whenText, status} from './lib/nextevent.js';
import {fmtDays} from './lib/regwindow.js';
import {ckCodeHTML} from './qrcheckin.js';
import {alertSlot, fillAlerts, signInCard} from './alertsetup.js';
let N = null;   // {uid, ids, cid, e, runs, off, timer, code}
const box = () => document.getElementById('nextev');
const money = n => '$' + (Number.isInteger(n) ? n : n.toFixed(2));

export const nextEventBox = (G, contests) => `<div id="nextev">${G.user ? html(G, contests) : signInCard()}</div>`;
// Called after every drawing of Home. Looks again only when the person or the list of coming events has changed.
export function followNext(G, contests) {
  fillAlerts();
  const uid = G.user?.uid || '', ids = upcoming(contests()).map(c => c.id).join();
  if (N && N.uid === uid && N.ids === ids) return;
  stopNext(); if (!uid) return;
  N = {uid, ids, off: []}; find(G, contests, N);
}
export function stopNext() { if (!N) return; clearTimeout(N.timer); N.off.forEach(f => f()); N = null; }
function show(G, contests) { const el = box(), h = html(G, contests()); if (el && el.innerHTML !== h && el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; fillAlerts(); } }
async function find(G, contests, me) {
  const reads = await Promise.all(upcoming(contests()).map(c => G.db.get(`contests/${c.id}/entries/${me.uid}`).then(e => ({c, e}), () => ({c, failed: true}))));
  if (N !== me) return;
  const r = pickNext(reads);
  if (r.retry) { me.timer = setTimeout(() => find(G, contests, me), 15000); return; }
  if (!r.c) return;
  me.cid = r.c.id;
  // Withdrawn while it was on screen: look for the one after it.
  me.off = [G.db.watch(`contests/${me.cid}/entries/${me.uid}`, e => { if (N !== me) return; if (!entered(e)) { stopNext(); show(G, contests); setTimeout(() => { if (box() && !N) followNext(G, contests); }, 0); return; } me.e = e; show(G, contests); }),
    G.db.watchWhere(`contests/${me.cid}/runs`, 'uid', me.uid, l => { if (N !== me) return; me.runs = l || []; show(G, contests); })];
  if (N !== me) me.off.forEach(f => f());   // it ended while these were starting
}
function html(G, contests) {
  const c = N?.e && N.runs && N.uid === G.user?.uid && (contests || []).find(x => x.id === N.cid); if (!c) return '';
  const s = status(c, N.e, N.runs), days = fmtDays(c), when = whenText(c), id = G.esc(c.id);
  const pay = s.owed ? `<b>${money(s.owed)} to pay${s.present ? '' : ' at check-in'}</b>` : s.fees ? 'Paid' : '';
  const next = s.done ? 'All your runs are finished.' : !s.present ? '' : s.needsTech ? 'Next: get your tech inspection.' : s.owed ? 'Next: pay at the check-in table.' : 'You\u2019re all set. Watch the schedule for your runs.';
  return `<div class="card nextev"><div class="row nxtop"><span class="sub">Your next event \u00b7 ${when}</span><span class="pill ${s.present || s.classes.length ? '' : 'w'}">${s.present ? 'checked in' : s.classes.length ? 'registered' : 'waitlist'}</span></div>
    <h2><a href="#/c/${id}/info">${G.esc(c.name)}</a></h2><div class="sub">${G.esc([days, c.location].filter(Boolean).join(' \u00b7 '))}</div>
    ${s.classes.length ? `<div>${G.esc(s.classes.join(', '))}</div>` : ''}${s.waiting.length ? `<div class="sub">On the waitlist: ${G.esc(s.waiting.join(', '))}</div>` : ''}${pay ? `<div>${pay}</div>` : ''}${next ? `<div>${next}</div>` : ''}
    ${s.present || !s.classes.length ? '' : `<details class="ckcode" data-nxcode ${N.code ?? when === 'Today' ? 'open' : ''}><summary><b>My check-in code</b></summary>${ckCodeHTML(N.uid, c.id)}</details>`}
    <div class="row">${s.done ? `<a class="btn sm pri" href="#/c/${id}/results">Results</a>` : `<a class="btn sm ${s.present ? 'pri' : ''}" href="#/c/${id}/schedule">Schedule</a>`}<a class="btn sm" href="#/c/${id}/register">My registration</a></div></div>${s.done || !s.classes.length ? '' : alertSlot(c.id, c.name)}`;
}
// Home is redrawn whenever an event changes; the code stays the way the driver left it.
document.addEventListener('click', e => { const d = e.target.closest?.('[data-nxcode] > summary')?.parentElement; if (d && N) N.code = !d.open; });
