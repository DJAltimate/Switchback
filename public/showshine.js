// Show and Shine / Best in Show (prizes phase 5).
//  Event: showShine {on, scales}; vote {state: 'closed'|'open'|'done', round, qr, runoff: {scale: [uids]}, tally: {uid: n}, winners: {scale: uid}}.
//  contests/{cid}/ssEntries/{uid} = {uid, display, carNumber, carName, model, scale, photo}: each contestant's ONE truck (public).
//    model = make and model from My garage. The ballot shows only the photo, model and scale: never the owner.
//  contests/{cid}/ballots/{id} = {round, device, voter, withUids, votes: {scale: uid}, at}: anyone may add while voting is
//    open (no sign-in; one set of ballots per phone, kept on the phone: an honor system like the old gate markers).
// Voting: #/c/{cid}/vote. Screen 1 who's voting on this phone (me + kids), screen 2 "I'm here with…" (can't go back),
// screen 3 one favorite per scale for each person, the trucks of the people they came with greyed out.
// #/c/{cid}/vote/station = the voting station: no phone limit, resets for the next person.
import {paint} from './lib/paint.js';
import {truckText} from './lib/trucks.js';
import {seasonOf, pastWinners, needEntries, pastWinOf, winnerTruck, photoProblem, shineScale, shineScaleName} from './lib/shine.js';
let G = {};
const $ = s => document.querySelector(s);
const esc = s => G.esc(s);
export const SCALES = ['1/18', '1/24', '1/30'];
export const scalesOf = c => (c?.showShine?.scales?.length ? c.showShine.scales : SCALES);
const MAXP = 6;

export function initSS(deps) {
  G = deps;
  document.addEventListener('click', e => { const t = e.target.closest('[data-ss]'); if (t && !t.matches('input[type=checkbox]')) click(t).catch(x => G.toast('Could not save: ' + (x?.message || x))); });
  document.addEventListener('change', e => { const t = e.target.closest('[data-ssf]'); if (t) ssField(t); const w = e.target.closest('input[type=checkbox][data-ss]'); if (w) click(w).catch(x => G.toast('Could not save: ' + (x?.message || x))); });
  document.addEventListener('input', e => { const t = e.target.closest('input[data-ssf=carName]'); if (t) ssField(t); });
}
const ST = () => G.ST(), C = () => ST().c || {};
const entriesSS = () => (ST().ssEntries || []).slice().sort((a, b) => String(a.carNumber || 999).localeCompare(String(b.carNumber || 999), undefined, {numeric: true}) || String(a.display).localeCompare(String(b.display)));
const label = e => (e.carNumber ? '#' + e.carNumber + ' ' : '') + (e.display || '');
// Make and model of a garage truck; on the ballot, entries saved before the model was kept fall back to the truck's name.
const carModel = car => String(truckText(car || {}) || car?.model || '').trim().replace(/\s+/g, ' ').slice(0, 80);
const ballotName = e => e.model || e.carName || 'Truck';

// ---------- the season rule: a truck that won Best in Show this season can't win again ----------
// Older events didn't save their winning trucks on the event, so their entries are read once.
const PASTENTS = {}, PASTLOAD = new Set();
export function pastList() {
  const k = x => x && ({...x, seasonKey: G.seasonKey?.(x) || ''}), c = k(C()), cid = ST().cid; if (!c?.compId) return [];
  const contests = (G.contests?.() || []).map(k);
  needEntries(contests, c, cid).filter(id => !PASTENTS[id] && !PASTLOAD.has(id)).forEach(id => {
    PASTLOAD.add(id);
    G.db().list(`contests/${id}/ssEntries`).then(x => { PASTENTS[id] = x || []; G.refresh?.(); }).catch(() => { PASTENTS[id] = []; });
  });
  return pastWinners(contests, c, cid, id => PASTENTS[id]);
}
// The win that keeps this entry from winning here, or null.
const pastWin = e => pastWinOf(e, pastList());
const outIds = () => { const p = pastList(); return new Set((ST().ssEntries || []).filter(e => pastWinOf(e, p)).map(e => e.id)); };
const wonAt = w => `Won Best in Show${w.eventName ? ' at ' + esc(w.eventName) : ''}`;

// ---------- registration ----------
// The form keeps its own state, because the registration form redraws when class counts change.
let REG = {};
// Follows the saved entry until the person changes something in the form.
export function ssRegInit(cid, mine, force) {
  const src = JSON.stringify(mine || null);
  if (!force && REG.cid === cid && (REG.touched || REG.src === src)) return;
  REG = {cid, src, on: !!mine, carId: mine?.carId || '', carName: mine?.carName || '', scale: mine?.scale || ''};
}
// The saved entry can arrive after the form is drawn. Without this the box stays unticked, and the next save removes the entry.
export function ssRegSync() {
  const cid = ST().cid, el = document.getElementById('ssreg'); if (ST().tab !== 'register' || !el || REG.cid !== cid) return;
  const was = REG; ssRegInit(cid, (ST().ssEntries || []).find(x => x.id === G.user()?.uid));
  if (REG !== was) el.outerHTML = ssRegHTML(ST().cars);
  document.dispatchEvent(new Event('regcheck'));   // register.js: is there anything to update?
}
// The chosen truck's scale comes from My garage. The driver is only asked when the garage has none, or one this event has no group for.
const regCar = () => (ST().cars || []).find(x => x.id === REG.carId);
const garageScale = () => shineScale(regCar()?.scale, scalesOf(C()));
const regScale = () => garageScale() || REG.scale;
function scaleBit() {
  const car = regCar(), all = scalesOf(C()), g = garageScale(); if (!car) return '';
  if (g) return `<p class="sub" style="margin:0">Scale: <b>${esc(car.scale)}</b>, from My garage.${g !== car.scale ? ` It competes in ${esc(shineScaleName(g, all))}.` : ''}</p>`;
  return `<label class="f2">Scale<select data-ssf="scale"><option value="">Choose\u2026</option>${all.map(s => `<option value="${esc(s)}" ${REG.scale === s ? 'selected' : ''}>${esc(shineScaleName(s, all))}</option>`).join('')}</select></label>
    <p class="sub" style="margin:4px 0 0">${car.scale ? `My garage says ${esc(car.scale)}, which has no group of its own at this event.` : 'My garage has no scale for this truck.'}</p>`;
}
const scalePaint = () => { const el = document.getElementById('ssscale'); if (el) el.innerHTML = scaleBit(); };
export function ssRegHTML(cars) {
  const c = C(); if (!c.showShine?.on) return '';
  return `<div class="card" id="ssreg"><h3 style="margin-top:0">Show and Shine <span class="sub">(optional)</span></h3><p class="sub">Enter one truck from My garage for Best in Show. After the runs, everyone votes for a favorite in each scale. Each contestant can enter one truck, in one scale.</p>
    <label class="f" style="font-weight:400"><input type="checkbox" data-ssf="on" ${REG.on ? 'checked' : ''}> Enter a truck in the Show and Shine</label>
    <div class="row wrap" ${REG.on ? '' : 'hidden'} id="ssregf">${cars?.length ? `<label class="f2">Truck<select data-ssf="carId"><option value="">Choose from My garage\u2026</option>${cars.map(x => `<option value="${esc(x.id)}" ${REG.carId === x.id ? 'selected' : ''}>${esc(x.name)}${x.scale ? ' (' + esc(x.scale) + ')' : ''}</option>`).join('')}</select></label>
    <div id="ssscale" style="flex-basis:100%">${scaleBit()}</div>
    <div id="ssphoto" style="flex-basis:100%">${photoBit()}</div>
    <p class="note" id="sspast" style="flex-basis:100%" ${regPast() ? '' : 'hidden'}>${regPast()}</p>` : '<p class="sub" style="flex-basis:100%">Show and Shine trucks come from <a href="#/me">My garage</a>, with a photo. Add your truck there, then come back to enter it.</p>'}</div></div>`;
}
// The chosen truck's photo: shown when fresh, else a prompt to take a new one right here (saved to My garage).
function photoBit() {
  const car = (ST().cars || []).find(x => x.id === REG.carId); if (!car) return '';
  const why = photoProblem(car, C());
  return why ? `<div class="note warnline">${esc(why)}<div class="row" style="margin-top:6px"><label class="btn sm pri">Take or choose a photo<input type="file" accept="image/*" capture="environment" data-ssf="photo" hidden></label></div></div>`
    : `<div class="row"><img class="pzthumb" src="${esc(car.photo)}" alt=""><span class="sub">This photo goes on the ballot.</span></div>`;
}
const photoPaint = () => { const el = document.getElementById('ssphoto'); if (el) el.innerHTML = photoBit(); };
async function newPhoto(t) {
  const f = t.files?.[0], car = (ST().cars || []).find(x => x.id === REG.carId), uid = G.user()?.uid; if (!f || !car || !uid) return;
  try { const photo = await G.shrink(f), photoAt = Date.now(); await G.db().set(`profiles/${uid}/cars/${car.id}`, {photo, photoAt}); Object.assign(car, {photo, photoAt}); photoPaint(); document.dispatchEvent(new Event('regcheck')); G.toast('Photo saved to My garage.'); }
  catch (x) { G.toast('Could not save the photo: ' + (x?.message || x)); }
}
// The registration form's truck, when it already won this season.
function regPast() {
  const car = (ST().cars || []).find(x => x.id === REG.carId), uid = G.user()?.uid || '';
  const w = pastWin(car ? {carId: car.id} : {uid, carName: REG.carName});
  return w ? `${wonAt(w)} this season, so it can be shown, but it can\u2019t win again until next season.` : '';
}
const regPastPaint = () => { const el = document.getElementById('sspast'); if (el) { const t = regPast(); el.textContent = t; el.hidden = !t; } };
function ssField(t) {
  const k = t.dataset.ssf; REG.touched = true;
  if (k === 'on') { REG.on = t.checked; const f = document.getElementById('ssregf'); if (f) f.hidden = !t.checked; return; }
  if (k === 'photo') { newPhoto(t); return; }
  REG[k] = t.value;
  if (k === 'carId' || k === 'carName') { regPastPaint(); photoPaint(); }
  if (k === 'carId') {
    const nm = document.querySelector('[data-ssf=carName]'); if (nm) nm.hidden = t.value !== '_typed';
    REG.scale = ''; scalePaint();   // never carry one truck's scale over to another
  }
}
// Returns an error to show, or '' when fine.
export function ssCheck() {
  if (!C().showShine?.on || !REG.on) return '';
  const car = (ST().cars || []).find(x => x.id === REG.carId);
  if (!car) return 'Choose your Show and Shine truck from My garage, or untick it.';
  if (!regScale()) return 'Choose the Show and Shine scale.';
  { const why = photoProblem(car, C()); if (why) return 'Show and Shine: ' + why; }
  return '';
}
// Would saving the form change this contestant's entry? A new photo, name or scale in My garage counts too.
export function ssChanged() {
  if (!C().showShine?.on) return false;
  const was = (ST().ssEntries || []).find(x => x.id === G.user()?.uid), car = regCar();
  if (!REG.on || !was) return REG.on !== !!was;
  if (REG.carId !== (was.carId || '')) return true;
  return !!car && (regScale() !== (was.scale || '') || car.name.slice(0, 40) !== was.carName || (car.photo || '') !== (was.photo || '') || (was.model !== undefined && carModel(car) !== was.model));
}
// After the registration saves: write or remove this contestant's one entry.
// Take the form's choices before saving: saving the entry redraws the form.
export const ssSnapshot = () => ({...REG, scale: regScale()});
export async function ssSaveFromForm(uid, entry, REG, st = ST()) {   // st = the event the form was for
  if (!st.c?.showShine?.on || !REG) return;
  const path = `contests/${st.cid}/ssEntries/${uid}`, had = (st.ssEntries || []).some(x => x.id === uid);
  if (!REG.on) { if (had) await G.db().del(path); return; }
  const car = (st.cars || []).find(x => x.id === REG.carId);
  await G.db().set(path, {uid, display: entry.name || '', carNumber: String(car?.number || entry.carNumber || ''), carId: car?.id || '', carName: (car ? car.name : String(REG.carName || '').trim()).slice(0, 40), model: carModel(car), scale: REG.scale, photo: car?.photo || '', at: Date.now()}, false);
}

// ---------- check-in (staff) ----------
export function ssCheckinBit(e) {
  if (!C().showShine?.on) return '';
  const s = (ST().ssEntries || []).find(x => x.id === e.id);
  return `<button class="btn sm" data-ss="ckedit" data-id="${esc(e.id)}">${s ? 'S&S: ' + esc(s.scale) + (pastWin(s) ? ' (past winner)' : '') : '+ Show and Shine'}</button>`;
}
function ckDialog(uid) {
  const e = (ST().entries || []).find(x => x.id === uid), s = (ST().ssEntries || []).find(x => x.id === uid) || {};
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'ssm';
  ov.innerHTML = `<div class="modalbox" style="max-width:460px"><h3 style="margin-top:0">Show and Shine: ${esc(e?.name || '')}</h3><p class="sub">One truck per contestant.</p>
    <label class="f">Truck name</label><input id="sk_name" maxlength="40"><label class="f">Make and model <span class="muted">(shown on the ballot)</span></label><input id="sk_model" maxlength="80" placeholder="e.g. Axial SCX24 Bronco"><label class="f">Scale</label><select id="sk_scale">${scalesOf(C()).map(x => `<option value="${esc(x)}" ${s.scale === x ? 'selected' : ''}>${esc(shineScaleName(x, scalesOf(C())))}</option>`).join('')}</select>
    <label class="f">Photo <span class="muted">(optional)</span></label><div class="row"><img id="sk_img" class="pzthumb big" alt="" ${s.photo ? '' : 'hidden'}><label class="btn sm">Take or choose photo<input type="file" accept="image/*" capture="environment" id="sk_file" hidden></label></div>
    <div id="sk_err" class="sub"></div><div class="row" style="margin-top:12px"><button class="btn pri" data-ss="cksave" data-id="${esc(uid)}">Save</button><button class="btn" data-ss="close">Cancel</button>${s.scale ? `<button class="btn warn" data-ss="ckdel" data-id="${esc(uid)}" style="margin-left:auto">Remove entry</button>` : ''}</div></div>`;
  document.body.appendChild(ov);
  $('#sk_name').value = s.carName || ''; $('#sk_model').value = s.model || ''; if (s.photo) $('#sk_img').src = s.photo;
  SK = {photo: s.photo || '', e};
  $('#sk_file').addEventListener('change', async ev => { const f = ev.target.files?.[0]; if (!f) return; try { SK.photo = await G.shrink(f); $('#sk_img').src = SK.photo; $('#sk_img').hidden = false; } catch (x) { $('#sk_err').textContent = x.message; } });
}
let SK = null;

// ---------- Manage > Show & Shine: switch, voting controls, results and this season's past winners ----------
export function shineTab() { paint(G.$tb(), ssSetupCard()); }
export function ssSetupCard() {
  const c = C(), on = !!c.showShine?.on, v = c.vote || {}, ents = entriesSS(), full = G.full ? G.full() : true;
  const state = v.state || 'closed', season = G.seasonName?.(c) || seasonOf(c), past = on ? pastList() : [], out = outIds();
  return `<div id="sscard"><div class="card"><h3>Show and Shine</h3>
    ${full ? `<label class="f" style="font-weight:400"><input type="checkbox" data-ss="toggle" ${on ? 'checked' : ''}> Hold a Show and Shine (Best in Show by scale, voted by everyone)</label>` : on ? '' : '<p class="muted">The organizer hasn\u2019t turned on a Show and Shine for this event.</p>'}
    ${on ? `<p class="sub">${ents.length} truck${ents.length === 1 ? '' : 's'} entered: ${scalesOf(c).map(s => `${esc(s)}: ${ents.filter(e => e.scale === s).length}`).join(' · ')}${out.size ? ` (${out.size} past winner${out.size === 1 ? '' : 's'}, not eligible)` : ''}. Contestants enter when registering, or at check-in.</p>
    <div class="row wrap" style="align-items:center"><span class="pill ${state === 'open' ? '' : 'w'}">Voting ${state === 'open' ? 'open' + (v.round > 1 ? ' (runoff)' : '') : state === 'done' ? 'finished' : 'closed'}</span>
      ${state !== 'open' ? `<button class="btn sm pri" data-ss="open">${state === 'done' ? 'Reopen voting' : 'Open voting'}</button>` : '<button class="btn sm pri" data-ss="closev">Close voting</button>'}
      <button class="btn sm" data-ss="qr">${v.qr ? 'Hide QR code on the TV' : 'Show voting QR code on the TV'}</button>
      <a class="btn sm" href="#/c/${esc(ST().cid)}/vote/station" target="_blank" rel="noopener">Open a voting station</a></div>
    <p class="sub">Opening voting sends a phone alert to everyone with alerts on for this event. Voters scan the QR code (no sign-in): they add any kids voting on the same phone, pick who they came with, then choose one truck per scale.</p></div>
    <div class="card"><h3>Results</h3><div id="ssresults">${resultsHTML()}</div></div>
    <div class="card"><h3>Past winners${season ? ' this season (' + esc(season) + ')' : ''}</h3>
      <p class="sub">${c.compId ? `A truck that wins Best in Show can\u2019t win again for the rest of the season. Past winners can still be entered and shown; they\u2019re greyed out on the ballot. ${full ? `The season is set in <a href="#/c/${esc(ST().cid)}/setup">Setup</a>.` : ''}` : 'This event isn\u2019t part of a competition, so there\u2019s no season.'}</p>
      ${past.length ? past.map(w => `<div class="ssres"><b>${esc(w.scale)}</b> ${esc(w.carName || 'Truck')} <span class="sub">${esc((w.carNumber ? '#' + w.carNumber + ' ' : '') + w.display)} · ${esc(w.eventName)}</span>${(ST().ssEntries || []).some(e => pastWinOf(e, [w])) ? ' <span class="pill w">entered here</span>' : ''}</div>`).join('') : c.compId ? '<p class="muted">No Best in Show winners yet this season.</p>' : ''}</div>` : ''}</div>`;
}
function counts() {
  const c = C(), v = c.vote || {}, round = v.round || 1, out = {}, bs = (ST().ballots || []).filter(b => (b.round || 1) === round);
  scalesOf(c).forEach(s => { out[s] = {}; });
  const no = outIds();
  bs.forEach(b => Object.entries(b.votes || {}).forEach(([s, uid]) => { if (out[s] && uid && !no.has(uid)) out[s][uid] = (out[s][uid] || 0) + 1; }));
  if (round === 1) Object.entries(v.tally || {}).forEach(([uid, n]) => { const e = (ST().ssEntries || []).find(x => x.id === uid); if (e && out[e.scale] && !no.has(uid)) out[e.scale][uid] = (out[e.scale][uid] || 0) + (Number(n) || 0); });
  return {out, ballots: bs.length, round};
}
function resultsHTML() {
  const c = C(), v = c.vote || {}, {out, ballots, round} = counts(), ents = entriesSS();
  const scales = v.runoff && round > 1 ? Object.keys(v.runoff) : scalesOf(c);
  const rows = scales.map(s => {
    const list = Object.entries(out[s] || {}).sort((a, b) => b[1] - a[1]), top = list[0]?.[1] || 0, tied = list.filter(x => x[1] === top && top > 0);
    const name = uid => esc(label(ents.find(e => e.id === uid) || {display: '?'}));
    const win = v.winners?.[s];
    return `<div class="ssres"><b>${esc(s)}</b> ${win ? `<span class="pill">Winner: ${name(win)}</span>` : v.state === 'open' ? '<span class="sub">results hidden while voting is open</span>' : list.length ? list.slice(0, 5).map(([u, n]) => `${name(u)} <span class="sub">${n}</span>`).join(' · ') + (tied.length > 1 ? ' <span class="pill bad">tie</span>' : '') : '<span class="sub">no votes</span>'}</div>`;
  }).join('');
  const tiedScales = v.state !== 'open' && !v.winners ? scales.filter(s => { const l = Object.values(out[s] || {}).sort((a, b) => b - a); return l.length > 1 && l[0] === l[1] && l[0] > 0; }) : [];
  return `<p class="sub">${ballots} ballot${ballots === 1 ? '' : 's'} in${round > 1 ? ' (runoff)' : ''}.</p>${rows}
    ${v.state !== 'open' && !v.winners && ballots + Object.keys(v.tally || {}).length ? `<div class="row wrap">${tiedScales.length ? `<button class="btn sm pri" data-ss="runoff">Start a runoff for ${tiedScales.map(esc).join(', ')}</button>` : '<button class="btn sm pri" data-ss="confirm">Confirm winners</button>'}</div>` : ''}
    ${v.winners ? '<button class="btn sm" data-ss="unconfirm">Undo winners</button>' : ''}
    <details><summary class="sub">Counted gate markers instead? Enter the counts</summary><p class="sub">Added to the phone votes for the first round.</p>
      ${ents.map(e => `<div class="row" style="align-items:center"><span class="grow">${esc(label(e))} <span class="sub">${esc(e.scale)}${pastWin(e) ? ' · past winner, not counted' : ''}</span></span><input type="number" min="0" step="1" class="ppnum" data-ss-tally="${esc(e.id)}" value="${Number(v.tally?.[e.id]) || ''}"></div>`).join('') || '<p class="muted">No trucks entered.</p>'}
      ${ents.length ? '<button class="btn sm" data-ss="savetally">Save counts</button>' : ''}</details>`;
}
// The TV shows the voting QR code while voting is open and the organizer has it on.
export function voteTvHTML() {
  const c = C(), url = `${location.origin}/#/c/${ST().cid}/vote`;
  return `<div class="tvroot tvvote"><div class="tvhead"><div class="t">Best in Show voting is open</div></div>
    <div class="tvvoteb"><div class="tvqr">${G.qrSVG(url, {px: 10})}</div><div><h1>Scan to vote</h1><p>One favorite truck in each scale: ${scalesOf(c).map(esc).join(', ')}.</p><p>No sign-in needed. Add your kids on the same phone.</p><p class="sub">${esc(url.replace(/^https?:\/\//, ''))}</p></div></div></div>`;
}

// ---------- the voting page ----------
let V = null;
const devKey = cid => 'ssvoted:' + cid;
export function votePage(station) {
  const c = C(), body = G.$tb(), v = c.vote || {}, round = v.round || 1;
  if (!c.showShine?.on) { body.innerHTML = '<div class="card"><p>There’s no Show and Shine at this event.</p></div>'; return; }
  if (v.state !== 'open') { body.innerHTML = `<div class="card"><h2>Best in Show</h2><p>${v.state === 'done' && v.winners ? 'Voting is finished. Thanks for voting!' : 'Voting isn’t open yet. It opens after the last run.'}</p>${v.winners ? winnersHTML() : ''}</div>`; V = null; return; }
  let done = null; try { done = JSON.parse(localStorage.getItem(devKey(ST().cid)) || 'null'); } catch (e) {}
  if (!station && done?.round === round) { body.innerHTML = `<div class="card"><h2>Thanks for voting!</h2><p>${done.n} ballot${done.n === 1 ? '' : 's'} from this phone ${done.n === 1 ? 'was' : 'were'} counted.</p><p class="sub">Results are announced when voting closes.</p></div>`; return; }
  if (!V || V.cid !== ST().cid || V.round !== round || V.station !== !!station) V = {cid: ST().cid, round, station: !!station, step: 1, people: ['Me'], withUids: [], votes: {}, me: G.user()?.uid || ''};
  if (V.me && (ST().ssEntries || []).some(e => e.id === V.me) && !V.withUids.includes(V.me)) V.withUids.push(V.me);
  draw();
}
function draw() {
  const body = G.$tb(), c = C(), v = c.vote || {}, ents = entriesSS(), scales = v.runoff && V.round > 1 ? Object.keys(v.runoff) : scalesOf(c);
  const steps = `<div class="ssteps">${['Who’s voting', 'Here with', 'Vote'].map((s, i) => `<span class="${V.step === i + 1 ? 'on' : V.step > i + 1 ? 'done' : ''}">${i + 1}. ${s}</span>`).join('')}</div>`;
  if (V.step === 1) {
    body.innerHTML = `<div class="card ssvote">${steps}<h2>Who’s voting on this ${V.station ? 'screen' : 'phone'}?</h2><p class="sub">Each person gets one vote per scale. Kids can vote here too: add them by first name.</p>
      ${V.people.map((p, i) => `<div class="row" style="align-items:center"><span class="grow"><b>${i === 0 ? (V.station ? 'Voter' : 'Me') : esc(p)}</b></span>${i ? `<button class="btn sm" data-ss="rmkid" data-i="${i}">Remove</button>` : ''}</div>`).join('')}
      ${V.people.length < MAXP ? '<div class="row"><input id="ss_kid" maxlength="20" placeholder="Kid’s first name"><button class="btn" data-ss="addkid">+ Add</button></div>' : `<p class="sub">Up to ${MAXP} people per ${V.station ? 'screen' : 'phone'}.</p>`}
      <p><button class="btn pri big" data-ss="next1">Next</button></p></div>`;
    return;
  }
  if (V.step === 2) {
    const drivers = ents.length ? ents : [];
    body.innerHTML = `<div class="card ssvote">${steps}<h2>I’m here with…</h2><p class="sub">Select every driver you came with (or yourself, if you entered a truck). Their trucks are greyed out on your ballot. You can’t come back to this screen.</p>
      <div class="sswith">${drivers.map(e => `<label class="sswho ${V.withUids.includes(e.id) ? 'on' : ''}"><input type="checkbox" data-ss="with" data-id="${esc(e.id)}" ${V.withUids.includes(e.id) ? 'checked' : ''} ${e.id === V.me ? 'disabled' : ''}> ${esc(label(e))}</label>`).join('') || '<p class="muted">No trucks entered.</p>'}</div>
      <p><button class="btn pri big" data-ss="next2">${V.withUids.length ? 'Next' : 'I came on my own: Next'}</button></p></div>`;
    return;
  }
  if (V.step === 3) {
    const no = outIds();
    const ready = V.people.every((_, i) => scales.every(s => V.votes[i]?.[s] || !ents.some(e => e.scale === s && !V.withUids.includes(e.id) && !no.has(e.id) && (!v.runoff?.[s] || v.runoff[s].includes(e.id)))));
    body.innerHTML = `<div class="card ssvote">${steps}<h2>Vote for your favorites</h2>${V.round > 1 ? '<p class="note">Runoff: choose between the tied trucks.</p>' : ''}
      ${V.people.map((p, i) => `<div class="ssperson"><h3>${V.people.length > 1 ? (i === 0 ? (V.station ? 'Voter' : 'Me') : esc(p)) : ''}</h3>
        ${scales.map(s => { const list = ents.filter(e => e.scale === s && (!v.runoff?.[s] || V.round === 1 || v.runoff[s].includes(e.id)));
          return `<div class="ssscale"><b>${esc(s)}</b><div class="sstrucks">${list.map(e => { const won = no.has(e.id) && pastWin(e), off = V.withUids.includes(e.id) || !!won, on = V.votes[i]?.[s] === e.id && !off;
            return `<button class="sstruck ${on ? 'on' : ''} ${won ? 'sspast' : ''}" ${off ? 'disabled' : ''} data-ss="pick" data-i="${i}" data-s="${esc(s)}" data-id="${esc(e.id)}">${e.photo ? `<img src="${esc(e.photo)}" alt="">` : '<span class="ssnoimg"></span>'}<span>${esc(ballotName(e))}</span><span class="sub">${esc(shineScaleName(e.scale, scalesOf(c)))}${won ? ' · ' + wonAt(won) + ' this season' : V.withUids.includes(e.id) ? ' · with you' : ''}</span></button>`; }).join('') || '<span class="sub">No trucks in this scale.</span>'}</div></div>`; }).join('')}</div>`).join('')}
      <p><button class="btn pri big" data-ss="submit" ${ready ? '' : 'disabled'}>${ready ? 'Submit votes' : 'Choose one truck per scale for everyone'}</button></p></div>`;
  }
}
function winnersHTML() {
  const w = C().vote?.winners || {}, ents = ST().ssEntries || [];
  return `<div class="sswin">${Object.entries(w).map(([s, uid]) => { const e = ents.find(x => x.id === uid) || {}; return `<div class="sstruck on">${e.photo ? `<img src="${esc(e.photo)}" alt="">` : '<span class="ssnoimg"></span>'}<span>Best in Show ${esc(s)}</span><span class="sub">${esc(e.carName || '')} · ${esc(label(e))}</span></div>`; }).join('')}</div>`;
}
export const bisWinnersHTML = () => (C().vote?.winners && C().vote.state === 'done' ? `<h2>Best in Show</h2>${winnersHTML()}` : '');

async function click(t) {
  const a = t.dataset.ss, db = G.db(), cid = ST().cid;
  if (a === 'close') { $('#ssm')?.remove(); return; }
  if (a === 'addkid') { const n = ($('#ss_kid')?.value || '').trim().slice(0, 20); if (!n) return; if (V.people.length < MAXP) V.people.push(n); draw(); return; }
  if (a === 'rmkid') { V.people.splice(Number(t.dataset.i), 1); draw(); return; }
  if (a === 'next1') { V.step = 2; draw(); return; }
  if (a === 'with') { const id = t.dataset.id; V.withUids = t.checked ? [...new Set([...V.withUids, id])] : V.withUids.filter(x => x !== id); t.closest('.sswho')?.classList.toggle('on', t.checked); const b = document.querySelector('[data-ss=next2]'); if (b) b.textContent = V.withUids.length ? 'Next' : 'I came on my own: Next'; return; }
  if (a === 'next2') { V.step = 3; window.scrollTo(0, 0); draw(); return; }
  if (a === 'pick') { const i = Number(t.dataset.i); V.votes[i] = {...(V.votes[i] || {}), [t.dataset.s]: t.dataset.id}; draw(); return; }
  if (a === 'submit') {
    const dev = (() => { try { let d = localStorage.getItem('ssdev'); if (!d) { d = Math.random().toString(36).slice(2, 12); localStorage.setItem('ssdev', d); } return d; } catch (e) { return 'x' + Date.now(); } })();
    t.disabled = true;
    try {
      for (let i = 0; i < V.people.length; i++) await db.set(`contests/${cid}/ballots/${dev}-${V.round}-${i}-${Date.now().toString(36)}`, {round: V.round, device: dev, voter: i === 0 ? 'me' : 'kid', withUids: V.withUids.slice(0, 30), votes: V.votes[i] || {}, at: Date.now()}, false);
    } catch (e) { t.disabled = false; G.toast('Couldn’t send your votes. Check the connection and try again.'); return; }
    if (V.station) { G.toast(`Thanks! ${V.people.length} ballot${V.people.length === 1 ? '' : 's'} counted. Next voter.`); V = null; votePage(true); return; }
    try { localStorage.setItem(devKey(cid), JSON.stringify({round: V.round, n: V.people.length})); } catch (e) {}
    V = null; votePage(false); return;
  }
  // staff
  if (a === 'toggle') { await db.set('contests/' + cid, {showShine: {on: t.checked, scales: scalesOf(C())}}); return; }
  if (a === 'open') { await db.set('contests/' + cid, {vote: {state: 'open', round: C().vote?.state === 'done' ? 1 : (C().vote?.round || 1), qr: true, winners: null, ...(C().vote?.state === 'done' ? {runoff: null, decided: null} : {})}}); G.onVoteOpen?.(); G.toast('Voting is open, and the QR code is on the TV.'); return; }
  if (a === 'closev') { await db.set('contests/' + cid, {vote: {state: 'closed', qr: false}}); return; }
  if (a === 'qr') { await db.set('contests/' + cid, {vote: {qr: !C().vote?.qr}}); return; }
  if (a === 'savetally') { const tally = {}; document.querySelectorAll('[data-ss-tally]').forEach(x => { const n = Math.max(0, Math.round(Number(x.value) || 0)); if (n) tally[x.dataset.ssTally] = n; }); await db.set('contests/' + cid, {vote: {tally: null}}); await db.set('contests/' + cid, {vote: {tally}}); G.toast('Counts saved.'); return; }
  if (a === 'runoff') {
    const {out} = counts(), runoff = {};
    scalesOf(C()).forEach(s => { const l = Object.entries(out[s] || {}).sort((x, y) => y[1] - x[1]); if (l.length > 1 && l[0][1] === l[1][1] && l[0][1] > 0) runoff[s] = l.filter(x => x[1] === l[0][1]).map(x => x[0]); });
    const prev = Object.fromEntries(scalesOf(C()).filter(s => !runoff[s]).map(s => [s, Object.entries(out[s] || {}).sort((x, y) => y[1] - x[1])[0]?.[0] || null]).filter(x => x[1]));
    await db.set('contests/' + cid, {vote: {state: 'open', qr: true, round: (C().vote?.round || 1) + 1, runoff: null, decided: prev}}); await db.set('contests/' + cid, {vote: {runoff}});
    G.onVoteOpen?.(); G.toast('Runoff voting is open.'); return;
  }
  if (a === 'confirm') {
    const {out} = counts(), v = C().vote || {}, winners = {...(v.decided || {})};
    Object.keys(out).forEach(s => { const top = Object.entries(out[s]).sort((x, y) => y[1] - x[1])[0]; if (top && top[1] > 0) winners[s] = top[0]; });
    const ents = ST().ssEntries || [], winnerTrucks = {};
    Object.entries(winners).forEach(([s, uid]) => { const e = ents.find(x => x.id === uid); if (e) winnerTrucks[s] = winnerTruck(e); });
    await db.set('contests/' + cid, {vote: {winnerTrucks: null}});
    await db.set('contests/' + cid, {vote: {state: 'done', qr: false, winners, winnerTrucks}});
    await G.setBisWinners(winners); G.toast('Best in Show winners confirmed.'); return;
  }
  if (a === 'unconfirm') { await db.set('contests/' + cid, {vote: {state: 'closed', winners: null, winnerTrucks: null}}); await G.setBisWinners({}); return; }
  if (a === 'ckedit') return ckDialog(t.dataset.id);
  if (a === 'cksave') {
    const uid = t.dataset.id, name = $('#sk_name').value.trim(); if (!name) { $('#sk_err').textContent = 'Give the truck a name.'; return; }
    const e = SK.e || {};
    await db.set(`contests/${cid}/ssEntries/${uid}`, {uid, display: e.name || '', carNumber: e.carNumber || '', carId: '', carName: name.slice(0, 40), model: $('#sk_model').value.trim().replace(/\s+/g, ' ').slice(0, 80), scale: $('#sk_scale').value, photo: SK.photo || '', at: Date.now()}, false);
    $('#ssm')?.remove(); return;
  }
  if (a === 'ckdel') { await db.del(`contests/${cid}/ssEntries/${t.dataset.id}`); $('#ssm')?.remove(); return; }
}
