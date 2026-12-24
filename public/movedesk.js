// Check-in desk: a truck isn't allowed in the class it's entered in (say tech finds a "box stock" truck is modified).
// Move that entry to another class, or take it out when the driver doesn't want to move. Logic: lib/moveentry.js.
import {moveEntry, moveRuns} from './lib/moveentry.js';
import {freshId} from './lib/runmatch.js';
import {fits, moveTargets, truckSnap} from './lib/fit.js';
import {slotCar, slotWho, carKey, kidName} from './lib/youth.js';
import {classUsage} from './lib/waitlist.js';
import {normNumber, numberError, numberDocId} from './lib/numbers.js';
import {driverOf} from './lib/season.js';
import {fitFor, checkinNote} from './classfit.js';
let G = {}, M = null;   // M = {eid, sid, to, num, notStock, err, busy, holders: {num doc id: doc}}
const esc = s => G.esc(s), $ = s => document.querySelector(s), money = n => '$' + (Math.round(n * 100) / 100).toLocaleString('en-US');
const entry = () => G.ST().entries.find(e => e.id === M?.eid), slot = e => G.slotsFor(e).find(s => s.id === M.sid);
const who = (e, s) => (s.kid == null ? e.name : kidName(e, s.kid));

export function initMove(deps) { G = deps;
  document.addEventListener('click', e => { const t = e.target.closest?.('[data-mv]'); if (t && t.tagName === 'BUTTON') click(t).catch(x => { if (M) { M.busy = false; M.err = 'Could not save: ' + (x.code === 'permission-denied' ? 'you may need an organizer to do this one.' : x.message || x); draw(); } }); });
  document.addEventListener('change', e => { const t = e.target; if (!M || !t.dataset?.mv) return; read();
    if (t.dataset.mv === 'num') return;   // leaving the number box is often a tap on Move: a redraw now would swallow that tap
    M.err = ''; if (t.dataset.mv === 'to') M.num = null; draw(); });
}
// Under an entry on Check-in: what we know about its truck, and the button to move it.
export function moveBit(e, s) {
  const car = slotCar(e, s.k.id, s.i), f = fitFor(s.k), v = car?.id && (car.scale || car.build || car.model) ? fits(car, f) : {}, bad = v.ok === false, note = checkinNote(car, s.k);
  const can = G.can('walkin') && G.ST().c.classes.length > 1 && (f.build === 'stock' || bad) && (s.run.state || 'waiting') === 'waiting';
  const allow = G.isOrg() && (v.banned || car?.allowed) ? `<button class="linkbtn" data-mv="allow" data-id="${esc(e.id)}" data-s="${esc(s.id)}">${car.allowed ? 'Undo: don\u2019t allow this truck' : 'Allow this truck here'}</button>` : '';
  return note || can || allow ? `<div class="fitck">${note}${allow}${can ? `<button class="linkbtn" data-mv="open" data-id="${esc(e.id)}" data-s="${esc(s.id)}">${f.build === 'stock' && !v.banned ? 'Not box stock?' : 'Move to another class'}</button>` : ''}</div>` : '';
}
// Why tech can't pass this truck yet: it's on the class's "not allowed" list and no organizer allowed it. '' = go ahead.
export function techStop(e, s) {
  const car = slotCar(e, s.k.id, s.i), v = car?.id ? fits(car, fitFor(s.k)) : {};
  return v.banned ? `${v.why[0].toUpperCase() + v.why.slice(1)}. ${G.isOrg() ? 'Tap \u201cAllow this truck here\u201d first' : 'Ask an organizer to allow it'}, or pick another truck or class.` : '';
}
async function allowTruck(e, s) {
  const car = slotCar(e, s.k.id, s.i), allowed = !car.allowed;
  await G.db().set(`contests/${G.ST().cid}/entries/${e.id}`, {carsFor: {[s.k.id]: {[carKey(slotWho(e, s.k.id, s.i))]: {...car, allowed}}}});
  G.log('walkin', `${who(e, s)}, ${s.k.name}: ${allowed ? 'allowed' : 'no longer allowed'} ${car.name || 'their truck'} (${car.model || 'model on the not allowed list'})`);
  G.toast(allowed ? `${car.name || 'This truck'} is allowed in ${s.k.name} at this event.` : `${car.name || 'This truck'} is no longer allowed in ${s.k.name}.`);
}
const classes = () => G.ST().c.classes.map(k => ({...k, fit: fitFor(k)}));
const truck = (e, s) => ({...(slotCar(e, s.k.id, s.i) || {}), allowed: false, ...(M.notStock ? {build: 'modified'} : {})});
const targets = (e, s) => moveTargets(s.k, classes(), truck(e, s)).filter(k => !G.ST().c.prizeFinal?.[k.id]);
const numOf = (e, s) => { const c = slotCar(e, s.k.id, s.i); return String(c?.number || e.carNumber || ''); };

function open(eid, sid) {
  M = {eid, sid, holders: {}}; const e = entry(), s = e && slot(e); if (!s) { M = null; return; }
  M.notStock = fitFor(s.k).build === 'stock' && !fits(slotCar(e, s.k.id, s.i), fitFor(s.k)).banned; M.to = targets(e, s)[0]?.id || ''; M.num = null;
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'mvm'; ov.innerHTML = '<div class="modalbox" role="dialog" aria-modal="true" aria-label="Move to another class" style="max-width:480px"></div>'; document.body.appendChild(ov); draw();
}
const close = () => { $('#mvm')?.remove(); M = null; };
function read() { const v = m => $(`#mvm [data-mv="${m}"]`); if (v('to')) M.to = v('to').value; if (v('num')) M.num = v('num').value.trim(); if (v('mod')) M.notStock = v('mod').checked; }

// Someone else in the class with this number: at this event, or holding it for the season.
async function numberTaken(e, s, k, num) {
  const n = normNumber(num); if (num && n === null) return numberError(num); if (!n) return '';
  const me = driverOf(G.baseRun(e, s));
  for (const o of G.ST().entries.filter(x => !x.withdrawn)) for (const x of G.slotsFor(o)) if (x.k.id === k.id && normNumber(x.run.uid ? x.run.carNumber : numOf(o, x)) === n && driverOf(x.run.uid ? x.run : G.baseRun(o, x)) !== me) return `#${n} is already used in ${k.name} by ${who(o, x)}. Type another number.`;
  const cc = G.compClass(k), id = cc && numberDocId(G.ST().c.compId, cc.id, n); if (!id) return '';
  if (!(id in M.holders)) { const m = M; try { m.holders[id] = await Promise.race([G.db().get('numbers/' + id), new Promise(r => setTimeout(() => r(null), 4000))]); } catch (x) { m.holders[id] = null; } }
  const d = M?.holders[id]; return d && d.holder !== me ? `#${n} in ${k.name} belongs to ${d.name || 'another driver'}. Type another number.` : '';
}
function notes(e, s, k) {
  const out = [], c = G.ST().c, car = slotCar(e, s.k.id, s.i), all = G.slotsFor(e), me = who(e, s), paid = !s.free && s.run.paid;
  const same = x => x.kid === s.kid, sameTruck = x => car?.id && slotCar(e, x.k.id, x.i)?.id === car.id;
  const u = classUsage(G.ST().entries.filter(x => !x.withdrawn), c.classes)[k.id];
  if (u.limit && u.used >= u.limit) out.push(`<b>${esc(k.name)} is full</b> (${u.used} of ${u.limit}${u.waiting ? `, ${u.waiting} waiting` : ''}). Moving goes one over the limit.`);
  const there = all.filter(x => x.k.id === k.id && same(x));
  if (there.some(sameTruck)) out.push(`<b>This truck is already in ${esc(k.name)}</b> for ${esc(me)}. You probably want to take it out of ${esc(s.k.name)} instead.`);
  else if (there.length) out.push(`${esc(me)} already has ${there.length > 1 ? there.length + ' entries' : 'an entry'} in ${esc(k.name)}. This adds another.`);
  const v = fits(truck(e, s), k.fit); if (v.ok === false) out.push(`The truck may not fit ${esc(k.name)} either: ${esc(v.why)}.`);
  const a = Number(s.fee) || 0, b = Number(s.young ? k.feeYoung : k.feeAdult) || 0;
  if (!s.free && a !== b) out.push(paid ? (b > a ? `<b>Collect ${money(b - a)} more.</b> ${esc(k.name)} is ${money(b)} and they paid ${money(a)}.` : `<b>Give back ${money(a - b)}.</b> ${esc(k.name)} is ${money(b)} and they paid ${money(a)}.`) : `The fee changes from ${money(a)} to ${money(b)}.`);
  return out;
}
function draw() {
  const box = $('#mvm .modalbox'), e = entry(), s = e && slot(e); if (!box) return; if (!s) return close();
  const l = targets(e, s), k = l.find(x => x.id === M.to) || l[0], car = slotCar(e, s.k.id, s.i), num = M.num ?? numOf(e, s), stock = fitFor(s.k).build === 'stock', paid = !s.free && s.run.paid; M.to = k?.id || '';
  const shared = car?.id ? G.slotsFor(e).filter(x => x.id !== s.id && slotCar(e, x.k.id, x.i)?.id === car.id && fitFor(x.k).build === 'stock') : [];
  const list = k ? notes(e, s, k) : []; if (M.notStock && shared.length) list.push(`The same truck is also entered for ${shared.map(x => `${esc(who(e, x))} in ${esc(x.k.name)}`).join(' and ')}. Check ${shared.length > 1 ? 'those entries' : 'that entry'} too.`);
  const dis = M.busy ? 'disabled' : '';
  box.innerHTML = `<h3 style="margin-top:0">${esc(who(e, s))}: ${esc(s.k.name)}</h3><p class="sub">${car?.id || car?.number ? `Truck: ${car.number ? '#' + esc(car.number) + ' ' : ''}${esc(car.name || '')}` : 'No truck picked yet'}</p>
    ${stock ? `<label class="tick"><input type="checkbox" data-mv="mod" ${M.notStock ? 'checked' : ''} ${dis}> The truck isn\u2019t box stock</label>` : ''}
    ${k ? `<div class="row wrap"><label class="f2">Move to<select data-mv="to" ${dis}>${l.map(x => `<option value="${esc(x.id)}" ${x.id === k.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <label class="f2">Car number<input data-mv="num" inputmode="numeric" maxlength="3" style="width:80px" value="${esc(num)}" ${dis}></label></div>
      ${list.map(x => `<div class="note">${x}</div>`).join('')}
      <p class="sub">Tech needs to be ticked again in the new class. ${esc(who(e, s))} joins that class\u2019s line once tech is done.</p>` : '<p>There\u2019s no other class to move to.</p>'}
    ${M.err ? `<div class="note warnline" role="alert">${esc(M.err)}</div>` : ''}
    <div class="col mvbtns">${k ? `<button class="btn pri" data-mv="go" ${dis}>${M.busy ? 'Saving\u2026' : `Move to ${esc(k.name)}`}</button>` : ''}
    <button class="btn warn" data-mv="out" ${dis}>Driver says no: take it out${paid ? ` and give back ${money(s.fee)}` : ''}</button><button class="btn" data-mv="x" ${dis}>Cancel</button></div>`;
}
async function click(t) {
  const a = t.dataset.mv;
  if (a === 'open') { open(t.dataset.id, t.dataset.s); return; }
  if (a === 'x') { close(); return; }
  if (a === 'allow') { const e = G.ST().entries.find(x => x.id === t.dataset.id), s = e && G.slotsFor(e).find(x => x.id === t.dataset.s); if (s && G.isOrg()) { t.disabled = true; try { await allowTruck(e, s); } finally { t.disabled = false; } } return; }
  if (!M || M.busy || !['go', 'out'].includes(a)) return;
  read(); M.err = ''; M.busy = true; draw();
  const e = entry(), s = slot(e), to = a === 'go' ? classes().find(k => k.id === M.to) : null, stop = err => { if (M) { M.err = err; M.busy = false; draw(); } };
  const raw = M.num ?? numOf(e, s);
  if (to) { const bad = await numberTaken(e, s, to, raw); if (!M) return; if (bad) return stop(bad); }
  const old = slotCar(e, s.k.id, s.i), number = normNumber(raw) || '', name = who(e, s), paid = !s.free && s.run.paid;
  const car = old?.id || number ? {id: old?.id || '', name: old?.name || '', number, ...truckSnap(old), ...(M.notStock ? {build: 'modified'} : {}), ...(M.notStock ? {moved: true} : {})} : null;
  const cid = G.ST().cid, r = moveEntry(e, s.k.id, s.i, to?.id || null, car), all = G.slotsFor(e);
  const runs = Object.fromEntries(G.ST().allRuns.map(x => [x.id, x]));
  const p = moveRuns(r.map, (k, i) => all.find(x => x.k.id === k && x.i === i)?.id, (k, i) => freshId(e, k, G.ST().allRuns, i), runs, to && {classId: to.id, courseId: to.courseId || '', carId: car?.id || '', carName: car?.name || '', carNumber: number || String(e.carNumber || ''), tech: false});
  if (p.busy) return stop(`${p.busy.display || 'This driver'} was already called or has run in this class, so this can\u2019t be moved. ${to ? 'Add the new class under Add/Remove Classes instead.' : ''}`);
  await G.db().batch([{path: `contests/${cid}/entries/${e.id}`, update: r.entry}, ...p.del.map(id => ({path: `contests/${cid}/runs/${id}`, del: true})), ...Object.entries(p.set).map(([id, d]) => ({path: `contests/${cid}/runs/${id}`, set: d}))], true);
  G.log('walkin', to ? `${name}: moved from ${s.k.name} to ${to.name}${M?.notStock ? ' (not box stock)' : ''}` : `${name}: taken out of ${s.k.name}${paid ? `, ${money(s.fee)} to give back` : ''}`);
  close(); G.toast(to ? `${name} is in ${to.name} now. Tick tech when the truck passes.` : `${name} is out of ${s.k.name}.${paid ? ` Give back ${money(s.fee)}.` : ''}`);
}
