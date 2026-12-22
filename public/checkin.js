// Check-in tab (organizers): the driver list, marking people here, payments and walk-ins.
// Moved out of app.js unchanged; app.js passes in what it owns through G (live getters).
import {DEMO} from './lib/store.js';
import {joinAnswers} from './lib/contacts.js';
import {formOf, answersText} from './forms.js';
import {paint} from './lib/paint.js';
import {pushCard, pushState} from './push.js';
import {presentTick} from './audio.js';
import {classUsage} from './lib/waitlist.js';
import {ssCheckinBit} from './showshine.js';
import {moveBit} from './movedesk.js';
import {classSteps} from './walkins.js';
import {firstTimeBit, toAsk} from './firsttime.js';
import {payCheckinHTML, methodsOf} from './payments.js';
let G = {};
export function initCheckin(g) { G = g; }
// ---------- check-in (admin) ----------
function checkin() {
  const c = G.ST.c;
  let owed = 0, coll = 0;
  G.ST.entries.forEach(e => { let o = 0, c = 0; G.slotsFor(e).forEach(s => { if (!s.free) { o += s.fee; if (s.run.paid) c += s.fee; } }); owed += o; coll += G.collectedOf(e, o, c); });
  const here = G.ST.entries.filter(e => e.present).length, f = G.ST.ckf || 'all';
  // The search box and filters are drawn once, so live updates never steal the cursor while typing.
  if (!G.$('#ckhead')) { paint(G.$('#tabbody'), `<div id="ckhead"><div class="row" id="ckstats"></div>
    <div class="row ckbar"><input type="search" id="q" class="grow" placeholder="Search first or last name…" autocomplete="off" enterkeyhint="search" value="${G.esc(G.ST.q || '')}"><button class="btn" data-a="walkin">+ Walk-in</button></div>
    <div class="row"><button class="btn sm" data-a="ckscan">\u{1F4F7} Scan a check-in code</button></div>
    <div class="seg ckf">${[['all', 'All'], ['away', 'Not here yet'], ['owes', 'Owes money'], ['tech', 'Needs tech'], ['changed', 'Changed after check-in']].map(([k, l]) => `<button data-a="ckf" data-f="${k}">${l}</button>`).join('')}</div>${pushCard()}</div><div id="cklist"></div>`); pushState(); }
  const late = G.ST.entries.filter(e => G.lateSlots(e).length).length;
  const ask = toAsk().length;
  G.$('#ckstats').innerHTML = (late ? `<button class="pill w" data-a="ckf" data-f="changed">${late} changed after check-in</button>` : '') + (ask ? `<button class="pill w" data-a="ckf" data-f="first">Ask ${ask}: first time?</button>` : '') + `<span class="pill">${here}/${G.ST.entries.length} here</span><span class="pill" data-job="money">Collected $${coll} of $${owed}</span>` + waitlistHTML();
  document.querySelectorAll('.ckf button').forEach(x => x.classList.toggle('on', x.dataset.f === f));
  ckList();
}
// Waitlists, for organizers: who is waiting for each full class, in order, with a button to move someone in by hand.
function waitlistHTML() {
  const use = classUsage(G.ST.entries, G.ST.c.classes || []), rows = (G.ST.c.classes || []).filter(k => use[k.id]?.line.length);
  if (!rows.length) return '';
  return `<details class="card wl" ${G.ST.wlOpen ? 'open' : ''} data-a="wlopen"><summary><b>Waitlists</b> <span class="sub">${rows.map(k => `${G.esc(k.name)}: ${use[k.id].waiting} waiting`).join(' \u00b7 ')}</span></summary>
    ${rows.map(k => `<div class="sec">${G.esc(k.name)} <span class="sub">${use[k.id].used}/${use[k.id].limit || '\u221e'} entered</span></div>${use[k.id].line.map((w, i) => { const e = G.ST.entries.find(x => x.id === w.id) || {};
      return `<div class="deck row"><b style="width:26px">${i + 1}</b><div class="grow">${G.esc(e.name || w.id)} <span class="sub">${w.n} driver${w.n > 1 ? 's' : ''} \u00b7 since ${new Date(w.ts).toLocaleDateString([], {month: 'short', day: 'numeric'})}</span></div><button class="btn sm" data-a="wlin" data-id="${w.id}" data-k="${k.id}">Move in</button></div>`; }).join('')}`).join('')}</details>`;
}
document.addEventListener('toggle', e => { if (e.target.matches?.('details[data-a=actopen]')) G.ST.actOpen = e.target.open; if (e.target.matches?.('details.wl')) G.ST.wlOpen = e.target.open; if (e.target.matches?.('details.cmapj')) G.ST.cmapOpen = e.target.open; }, true);
// Organizer screens keep the public spots-left numbers up to date.
function publishClassUse() {
  if (!G.TEAM() || !G.ST.c || !G.ST.entries) return;
  const use = classUsage(G.ST.entries, G.ST.c.classes || []); Object.values(use).forEach(u => { u.line = u.line.map(w => ({id: w.id, n: w.n, ts: w.ts})); });
  if (JSON.stringify(use) === JSON.stringify(G.ST.classUse)) return;
  G.ST.classUse = use; G.db.set(`contests/${G.ST.cid}/live/classes`, {use, at: Date.now()}, false).catch(() => {});
}
const answersOf = e => { const a = joinAnswers(e, (G.ST.contacts || []).find(x => x.id === e.id)), old = e.heard && !e.answers ? {heard: e.heard, prev: e.prev ? 'Yes' : 'No'} : {}; return {...old, ...(a.answers || {})}; };
function ckList() {
  const c = G.ST.c, f = G.ST.ckf || 'all', words = (G.ST.q || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const owes = e => G.slotsFor(e).some(s => !s.free && !s.run.paid), asks = toAsk(), noTech = e => G.slotsFor(e).some(s => !s.run.tech);
  const es = G.ST.entries.filter(e => words.every(w => e.name.toLowerCase().split(/\s+/).some(p => p.startsWith(w)) || e.name.toLowerCase().includes(w)))
    .filter(e => f === 'all' || (f === 'away' && !e.present) || (f === 'owes' && owes(e)) || (f === 'tech' && e.present && noTech(e)) || (f === 'changed' && G.lateSlots(e).length) || (f === 'first' && asks.includes(e)))
    .sort((a, b) => a.name.split(' ').pop().localeCompare(b.name.split(' ').pop()));
  if (es.length === 1 && words.length) G.ST.open = {...(G.ST.open || {}), [es[0].id]: true};   // one match: open it straight away
  G.$('#cklist').innerHTML = (words.length || f !== 'all' ? `<div class="sub">${es.length} match${es.length === 1 ? '' : 'es'}</div>` : '') + (es.map(e => { const ss = G.slotsFor(e), bal = ss.filter(s => !s.free && !s.run.paid).reduce((a, s) => a + s.fee, 0), open = G.ST.open?.[e.id];
    return `<div class="card ${e.present ? 'here' : ''}"><div class="row" data-a="tog" data-id="${e.id}" style="cursor:pointer"><div class="grow"><b>${G.esc(e.name)}</b><div class="sub">${e.withdrawn ? '<span class="pill w">withdrew</span> ' : ''}${ss.length} entr${ss.length === 1 ? 'y' : 'ies'}${e.free ? ' · ' + e.free + ' free' : ''}${e.present ? ' · here' : ''}</div></div><b style="color:var(--${bal ? 'warn' : 'ok'})">${bal ? 'Owes $' + bal : 'Paid'}</b></div>
    ${open ? `<div class="row" style="margin:10px 0"><button class="btn ${e.present ? 'ok' : 'herebtn'}" data-a="here" data-id="${e.id}">${e.present ? '✓ Present' : 'Mark present'}</button>
     ${ssCheckinBit(e)}<span class="step" style="margin-left:auto">Free <button data-a="fm" data-id="${e.id}">−</button><b>${e.free || 0}</b><button data-a="fp" data-id="${e.id}">+</button></span></div>
     ${payCheckinHTML(e)}
     ${G.kidNamesHTML(e)}
     ${firstTimeBit(e)}
     <div>${e.freeAsk ? `<span class="pill">${G.esc(formOf(c).freeAskLabel || 'free entry question')}</span>` : ''}${e.setup ? '<span class="pill">setup help</span>' : ''}${e.judge !== 'no' ? '<span class="pill">judge</span>' : ''}${e.young ? `<span class="pill">${e.young} young driver${e.young > 1 ? 's' : ''}</span>` : ''}</div>
     ${ss.map(s => `<div class="ent"><div><b>${G.esc(s.k.name)}</b><div class="sub">${G.esc(s.label)} ${e.present && !s.run.uid ? '<span class="pill w">added after check-in</span> ' : ''}${s.free ? '<span class="fee free">FREE</span>' : `<button class="fee" data-a="rate" data-id="${e.id}" data-s="${s.id}">${s.young ? 'youth · $' + s.k.feeYoung : '18+ · $' + s.k.feeAdult}</button>`}</div>${G.truckPick(e, s)}${moveBit(e, s)}</div>
       <div class="cks">${ck(e.id, s.id, 'paid', 'Paid', s.free || s.run.paid, s.free || methodsOf(G.ST.c).length > 0)}${ck(e.id, s.id, 'tech', 'Tech', s.run.tech)}</div></div>`).join('')}
     ${(t => t ? `<details class="ans" data-job="contacts"><summary>Form answers</summary>${t}</details>` : '')(answersText(formOf(c), answersOf(e), G.esc))}<details class="drv" data-id="${e.id}" ${G.ST.drvOpen?.[e.id] ? 'open' : ''}><summary>Add/Remove Classes</summary>${classSteps(e, c.classes || [])}</details>
     <button class="rm" data-a="delentry" data-id="${e.id}">Delete this registration</button>` : ''}</div>`; }).join('') || `<p class="muted">${G.ST.entries.length ? 'Nobody matches.' : 'No registrations yet.'}</p>`);
}
const ck = (eid, sid, f, l, on, dis) => `<label class="ck"><input type="checkbox" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''} data-a="ck" data-id="${eid}" data-s="${sid}" data-f="${f}">${l}</label>`;
const entryById = id => G.ST.entries.find(e => e.id === id);
const slotById = (e, sid) => G.slotsFor(e).find(s => s.id === sid);
async function setPresent(e) {
  const on = !e.present; presentTick(); await G.db.set(`contests/${G.ST.cid}/entries/${e.id}`, {present: on});
  if (on && !e.perkMailed && !DEMO) G.db.idToken().then(t => fetch('/api/perk-email', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: G.ST.cid, uid: e.id, idToken: t})})).catch(() => {});
  const ee = {...e, present: on};
  for (const s of G.slotsFor(ee)) { const base = s.run.uid ? s.run : G.baseRun(ee, s); await G.db.set(`contests/${G.ST.cid}/runs/${s.id}`, {...(s.run.uid ? {} : base), present: on, ...G.joinLine(s, base, {...base, present: on})}); }
}
export {checkin, publishClassUse, ckList, entryById, slotById, setPresent};
