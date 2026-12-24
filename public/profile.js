import {photoDate} from './lib/shine.js';
import {eventStart} from './lib/regwindow.js';
import {normNumber, numberError} from './lib/numbers.js';
import {pedigreeFrom, mergePedigree, pedigreeLine, pedigreeSummary, validEmail} from './lib/pedigree.js';
import {SCALES, BRANDS, OTHER, CUSTOM, SORTS, listModel, modelsOf, findModel, isBrand, truckFields, pendingMatch, sortTrucks} from './lib/trucks.js';
import {runLink, truckHistory} from './mystats.js';
import {enteredEvents, newVisit, forgetEvents} from './myevents.js';
import {buildField, readBuild, buildAsk, buildText, movedNotes} from './classfit.js';
import {rivalNote} from './rivals.js';
import {syncTruckCard, dropTruckCard, minorCheck} from './truckcard.js';
import {renderWalkAsk} from './walklinks.js';
import {renderMyPrizes} from './myprizes.js';
import {payCodesHTML, renderPayCodes} from './payments.js';
// Driver profile and garage (#/me): name and car number that carry over between events, a garage of cars
// with photos and build notes, and every past run, by event and by car.
// profiles/{uid} = {first, last, carNumber, notifyReg, updatedAt}; profiles/{uid}/cars/{carId} = {name, number, brand, kit, body, typed,
// scale, model, build, notes, photo, ts} (brand to model: see lib/trucks.js; build = stock | modified | unsure: lib/fit.js)
// Each truck has its own car number; the driver's number is the default for a truck that has none.
let G = {};
export function initProfile(deps) { G = deps; watchResume();
  document.addEventListener('change', e => { const t = e.target; if (t.dataset?.cf) pickChanged(t.dataset.cf); else if (t.dataset?.gs) sortChanged(t); }); }
const $ = s => document.querySelector(s);
const esc = s => G.esc(s);

export async function loadProfile(uid) { try { return (await G.db().get(`profiles/${uid}`)) || null; } catch (e) { return null; } }
export async function loadCars(uid) { try { return (await G.db().list(`profiles/${uid}/cars`)).sort((a, b) => (a.ts || 0) - (b.ts || 0)); } catch (e) { return []; } }
export async function saveProfile(uid, d) { return G.db().set(`profiles/${uid}`, {...d, updatedAt: Date.now()}); }

// Shrink a photo to at most 720 px on the long side, JPEG, so it fits in the database (about 100 KB).
export function shrinkPhoto(file, max = 720, type = 'image/jpeg') {
  return new Promise((ok, no) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const x = c.getContext('2d'); if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }   // see-through pictures get white, not black
      x.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      let q = 0.8, d = c.toDataURL(type, q); if (type === 'image/png' && d.length > 250000) type = 'image/jpeg'; while (d.length > 250000 && q > 0.3) { q -= 0.1; d = c.toDataURL(type === 'image/png' ? 'image/jpeg' : type, q); } ok(d); };
    img.onerror = () => no(new Error('That file isn’t a photo this browser can read.')); img.src = url;
  });
}

// Past events: every contest this person registered for, with their runs and results.
async function history(uid) {
  const events = await enteredEvents(uid); if (events.missed && !events.length) throw new Error('not loaded');
  if (!events.missed) minorCheck(uid, events.map(e => e.entry)).catch(() => {});
  rivalNote(uid, events).then(h => { const el = $('#rivalnote'); if (el) el.innerHTML = h; }).catch(() => {});
  return Promise.all(events.map(async ({contest: c, entry: e, results}) => {
    // Every class they entered is final: the saved results have it all. Otherwise read the event's runs and scores.
    const saved = results.flatMap(d => (d.rows || []).filter(r => r.uid === uid).map(r => ({class: d.name, display: r.name, car: r.carName, carId: r.carId, total: r.total, timeMs: r.timeMs, place: r.place, of: d.rows.length, classId: d.classId, link: runLink(c.id, d.classId, r.runId)})));
    const want = Object.entries(e.counts || {}).filter(([, n]) => Number(n) > 0);
    if (want.length && want.every(([k, n]) => saved.filter(r => r.classId === k).length >= Number(n))) return {c, e, rows: saved};
    let runs = [], scores = [];
    try { const [r, s] = await Promise.all([G.db().listWhere(`contests/${c.id}/runs`, 'uid', uid), G.db().list(`contests/${c.id}/scores`)]); runs = r; scores = s; } catch (x) {}
    const rows = runs.map(r => { const s = scores.find(x => (x.runId || x.id) === r.id && x.status === 'final'), k = (c.classes || []).find(x => x.id === r.classId) || {};
      const ranked = s ? G.rankClass(scores.filter(x => x.classId === r.classId && x.status === 'final')) : [], me = ranked.find(x => (x.runId || x.id) === r.id);
      return {class: k.name || '', display: r.display, car: r.carName || e.cars?.[r.classId]?.name || '', carId: r.carId || e.cars?.[r.classId]?.id || '', total: s?.total, timeMs: s?.timeMs, place: me?.rank, of: ranked.length, link: results.some(d => (d.rows || []).some(x => x.runId === r.id)) ? runLink(c.id, r.classId, r.id) : ''}; });
    return {c, e, rows};
  }));
}
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

// The garage's cars are drawn and swapped one card at a time, so the page never jumps:
// Edit turns that card into the form in place, Save and Cancel turn it back.
let GAR = null;
const dflt = () => GAR?.pr?.carNumber || '';
const scaleText = s => (!s ? '' : s === OTHER ? 'Other scale' : s + ' scale');
function carCard(c) {
  return `<div class="card car" id="car_${esc(c.id)}">${c.photo ? `<img class="carphoto" src="${esc(c.photo)}" alt="">` : '<div class="carphoto none">\u{1F699}</div>'}
    <div class="grow"><b>${carNum(c, dflt()) ? `<span class="carnum">#${esc(carNum(c, dflt()))}</span> ` : ''}${esc(c.name)}</b><div class="sub">${esc([c.model, scaleText(c.scale), buildText(c.build)].filter(Boolean).join(' \u00b7 '))}</div>${matchBit(c) || buildAsk(c)}${c.notes ? `<div class="carnotes">${esc(c.notes)}</div>` : ''}<div class="sub" id="carrec_${esc(c.id)}">${esc(GAR?.rec?.[c.id] || '')}</div>
    ${c.pedigree?.length ? `<details class="pedigree"><summary>Pedigree: ${esc(pedigreeSummary(c.pedigree))}</summary>${c.pedigree.map(p => `<div class="sub">${esc(pedigreeLine(p))}</div>`).join('')}</details>` : ''}
    <div class="sub"><a href="#/me/truck/${esc(c.id)}">History and setup log</a></div>
    ${giveBit(c)}</div>
    <div class="col"><button class="btn sm" data-a="caredit" data-id="${esc(c.id)}">Edit</button><a class="btn sm" href="#/me/share/${esc(c.id)}" aria-label="Share ${esc(c.name)}">Share</a></div></div>`;
}
// A truck saved before the brand and model lists: show what its old text looks like and let the driver confirm it.
function matchBit(c) {
  const m = pendingMatch(c); if (!m) return '';
  const id = esc(c.id), ok = (t, use = '') => `<button class="btn pri sm" data-a="carok" data-id="${id}" data-use="${use}">${t}</button>`, pick = t => `<button class="btn sm" data-a="caredit" data-id="${id}">${t}</button>`;
  if (!m.sure) return `<div class="note carmatch">${m.brand === OTHER ? 'This truck isn\u2019t in our list as written.' : m.kit ? `We know <b>${esc(m.brand)}</b>, but \u201c${esc(m.kit)}\u201d isn\u2019t in our list.` : `Which <b>${esc(m.brand)}</b> is this?`}
    <div class="row">${pick('Pick the model')}${m.kit ? `<button class="btn sm" data-a="carok" data-id="${id}">Keep as written</button>` : ''}</div></div>`;
  const what = `<b>${esc(m.brand)} ${esc(m.kit)}</b>${m.body ? `, ${esc(m.body)}` : ''}`;
  if (c.scale && c.scale !== m.listScale) return `<div class="note carmatch">Is this ${what}? You chose ${esc(c.scale)}, but our list has it as ${esc(m.listScale)}.
    <div class="row">${ok('Yes, use ' + esc(m.listScale))}${ok('Yes, keep ' + esc(c.scale), 'mine')}${pick('Change')}</div></div>`;
  return `<div class="note carmatch">Is this ${what} (${esc(m.listScale)})?<div class="row">${ok('Looks right')}${pick('Change')}</div></div>`;
}
// ---- sorting: remembered on this phone ----
const SORTKEY = 'rcc_garage_sort';
let SORT = {by: 'model', desc: false, group: true};
try { SORT = {...SORT, ...JSON.parse(localStorage.getItem(SORTKEY) || '{}')}; } catch (e) {}
const DIRS = {model: ['Smallest first', 'Largest first'], num: ['1 to 999', '999 to 1'], name: ['A to Z', 'Z to A']};
function sortBar() {
  if ((GAR?.cars || []).length < 2) return '';
  return `<div class="row carsort"><label>Sort by <select data-gs="by">${SORTS.map(([k, t]) => `<option value="${k}" ${SORT.by === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <button class="btn sm" data-a="cardir" aria-label="Change the order. Now: ${(DIRS[SORT.by] || DIRS.model)[SORT.desc ? 1 : 0]}">\u21C5 ${(DIRS[SORT.by] || DIRS.model)[SORT.desc ? 1 : 0]}</button>
    <label><input type="checkbox" data-gs="group" ${SORT.group ? 'checked' : ''}> Group by scale</label></div>`;
}
function carsHTML() {
  const cars = GAR?.cars || []; if (!cars.length) return `<p class="muted" id="nocars">${GAR?.partial ? 'Your trucks haven\u2019t loaded yet.' : 'No trucks yet.'}</p>`;
  if (cars.length < 2) return cars.map(carCard).join('');
  return sortTrucks(cars, SORT, c => carNum(c, dflt())).map(g => `${g.scale === null ? '' : `<h3 class="scalehd">${g.scale ? esc(scaleText(g.scale)) : 'No scale set'} <span class="sub">${g.cars.length}</span></h3>`}${g.cars.map(carCard).join('')}`).join('');
}
const matchNote = () => { const n = (GAR?.cars || []).filter(pendingMatch).length;
  return n ? `<div class="note">We\u2019ve added brand and model lists. Please check ${n === 1 ? 'the truck' : `the ${n} trucks`} marked below, so ${n === 1 ? 'it sorts' : 'they sort'} in the right place.</div>` : ''; };
// Redraw the list in its order. show = a truck to keep in view when it moved.
function drawCars(show) {
  const el = document.querySelector('.cars'); if (!el) return;
  el.innerHTML = carsHTML(); const b = $('#carsort'); if (b) b.innerHTML = sortBar();
  const m = $('#matchnote'); if (m) m.innerHTML = matchNote(); const d = $('#dupnote'); if (d) d.innerHTML = dupNote(); const bn = $('#badnote'); if (bn) bn.innerHTML = badNote();
  if (show) document.getElementById('car_' + show)?.scrollIntoView({block: 'nearest'});
}
const movedDraw = () => { const m = $('#movednote'); if (m) m.innerHTML = movedNotes(GAR?.cars, GAR?.hist); };
// A truck with a share card: what others see follows every change here.
const cardFollows = c => syncTruckCard(GAR.uid, c).then(on => { if (on) G.toast('Saved. Its share card is updated too.'); }).catch(() => {});
// Box stock or modified was answered with one tap (classfit.js).
export function buildSaved(id, build) { const c = GAR?.cars.find(x => x.id === id); if (!c) return; c.build = build; EDITS++; cardFollows(c); movedDraw(); swap($('#car_' + CSS.escape(id)), carCard(c)); }
const formOpen = () => { if (!document.querySelector('.carform')) return false; G.toast('Save or cancel the truck you\u2019re editing first.'); return true; };
function setSort(d) { if (!formOpen()) { SORT = {...SORT, ...d}; try { localStorage.setItem(SORTKEY, JSON.stringify(SORT)); } catch (e) {} drawCars(); } else { const b = $('#carsort'); if (b) b.innerHTML = sortBar(); } }
const sortChanged = t => setSort(t.dataset.gs === 'group' ? {group: t.checked} : {by: t.value, desc: false});
// ---- giving a truck to someone else ----
// transfers/{id} = {fromUid, fromName, toEmail, carId, car, pedigree, status: offered | accepted | declined | cancelled | done, at}.
// The new owner accepts in their garage; the truck keeps its id, so its Best in Show win this season goes with it.
const offerOf = c => (GAR?.out || []).find(x => x.carId === c.id && ['offered', 'declined'].includes(x.status));
function giveBit(c) {
  if (!GAR?.out) return '';   // not known yet whether it's already on offer
  const o = offerOf(c);
  if (o?.status === 'offered') return `<div class="sub">Offered to ${esc(o.toEmail)}, waiting for them to accept in their garage. <button class="btn sm" data-a="givecancel" data-id="${esc(o.id)}">Cancel</button></div>`;
  if (o?.status === 'declined') return `<div class="sub">${esc(o.toEmail)} declined this truck. <button class="btn sm" data-a="givecancel" data-id="${esc(o.id)}">OK</button></div>`;
  return GAR?.giving === c.id ? `<div class="giveform"><label class="f">Give this truck to (their sign-in email)</label><input type="email" id="gv_email" maxlength="120" placeholder="name@example.com">
    <label class="f" style="font-weight:400"><input type="checkbox" id="gv_hide"> Hide my name on its pedigree</label>
    <p class="sub">They accept it in My garage. It leaves your garage then, with its photo, build notes, pedigree and total record (runs, finishes, drivers beaten). If it just raced, wait until those results are final so they count. Your results stay yours, and your car numbers stay with you.</p>
    <div class="row"><button class="btn pri sm" data-a="givesend" data-id="${esc(c.id)}">Send</button><button class="btn sm" data-a="givestop">Cancel</button></div></div>` : `<button class="linkbtn sub" data-a="givestart" data-id="${esc(c.id)}">Sold it or giving it away?</button>`;
}
function incomingHTML() {
  const l = (GAR?.in || []).filter(x => x.status === 'offered');
  return l.map(x => `<div class="note"><b>${esc(x.fromName || 'Someone')}</b> is giving you their truck <b>${esc(x.car?.name || '')}</b>${x.pedigree?.length ? ` (${esc(pedigreeSummary(x.pedigree))})` : ''}.
    <div class="row" style="margin-top:6px"><button class="btn pri sm" data-a="giveaccept" data-id="${esc(x.id)}">Add it to my garage</button><button class="btn sm" data-a="givedecline" data-id="${esc(x.id)}">No thanks</button></div></div>`).join('');
}
const once = (field, val) => new Promise(res => { let u = null, done = false; const t = setTimeout(() => { if (!done) { done = true; res(null); u?.(); } }, 20000);
  u = G.db().watchWhere('transfers', field, val, l => { if (done) return; done = true; clearTimeout(t); res(l || []); setTimeout(() => u?.(), 0); }); });
async function loadTransfers(user) {
  const [out, inc] = await Promise.all([once('fromUid', user.uid), user.email ? once('toEmail', String(user.email).toLowerCase()) : []]);
  if (!out || !inc) return null;
  // A truck the other person accepted leaves this garage.
  for (const x of out.filter(x => x.status === 'accepted')) { try { await dropTruckCard(user.uid, x.carId); } catch (e) { continue; } await G.db().del(`profiles/${user.uid}/cars/${x.carId}`).catch(() => {}); await G.db().set('transfers/' + x.id, {status: 'done'}).catch(() => {}); }
  return {out: out.filter(x => x.status !== 'accepted'), inc, gone: out.filter(x => x.status === 'accepted').map(x => x.carId)};
}
// ---- the brand, model and scale part of the car form ----
// PICK = what is chosen now: brand/kit are a list entry, '_other', '_custom' or ''; keep = a scale the driver chose
// that differs from the list's, for the model it was chosen for.
let PICK = {};
function pickFrom(c) {
  const p = c?.brand ? listModel(c) : pendingMatch(c) || {brand: '', kit: '', body: ''}, listed = isBrand(p.brand), known = findModel(p.brand, p.kit);
  return {brand: !p.brand ? '' : p.brand === CUSTOM ? '_custom' : listed ? p.brand : '_other', brandT: listed || [OTHER, CUSTOM].includes(p.brand) ? '' : p.brand,
    kit: known ? known.name : p.kit ? '_other' : '', kitT: known ? '' : p.kit || '', body: p.body || '', scale: c?.scale || p.scale || '', keep: known && c?.scale && c.scale !== known.scale ? {kit: known.name, scale: c.scale} : null};
}
function pickHTML() {
  const P = PICK, opt = (v, t) => `<option value="${esc(v)}" ${v === P.scale ? 'selected' : ''}>${esc(t)}</option>`, ms = modelsOf(P.brand), known = findModel(P.brand, P.kit);
  const mopts = l => l.map(m => `<option value="${esc(m.name)}" ${P.kit === m.name ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
  const now = ms.filter(m => !m.older), old = ms.filter(m => m.older), typeKit = P.brand === '_other' || P.brand === '_custom' || (P.brand && P.kit === '_other');
  const keep = known && P.keep?.kit === P.kit ? P.keep.scale : '';
  return `<div class="row wrap"><label class="f2">Brand<select id="cf_brand" data-cf="brand"><option value="">Choose\u2026</option>${BRANDS.map(b => `<option ${P.brand === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}<option value="_other" ${P.brand === '_other' ? 'selected' : ''}>Other brand</option><option value="_custom" ${P.brand === '_custom' ? 'selected' : ''}>Custom Build</option></select></label>
    ${ms.length ? `<label class="f2">Model<select id="cf_kit" data-cf="kit"><option value="">Choose\u2026</option>${old.length ? `<optgroup label="Current">${mopts(now)}</optgroup><optgroup label="Older">${mopts(old)}</optgroup>` : mopts(now)}<option value="_other" ${P.kit === '_other' ? 'selected' : ''}>Other</option></select></label>` : ''}
    ${P.brand === '_other' ? `<label class="f2">Brand name<input type="text" id="cf_brandt" maxlength="40" value="${esc(P.brandT)}" placeholder="Type the brand"></label>` : ''}
    ${typeKit ? `<label class="f2">${P.brand === '_custom' ? 'Chassis' : 'Model name'}<input type="text" id="cf_kitt" maxlength="60" value="${esc(P.kitT)}" placeholder="${P.brand === '_custom' ? 'Enter the chassis used' : 'Type the model'}"></label>` : ''}</div>
    <div class="row wrap" style="margin-top:10px"><label class="f2">Body or version <input type="text" id="cf_body" maxlength="60" value="${esc(P.body)}" placeholder="Optional, e.g. Bronco"></label>
    ${known ? `<div class="f2 scaleset"><b>Scale</b><div>${esc(keep || known.scale)} <span class="sub">${keep ? `you chose this; our list says ${esc(known.scale)} <button type="button" class="linkbtn" data-a="carscale">Use ${esc(known.scale)}</button>` : 'filled in for this model'}</span></div></div>`
      : `<label class="f2">Scale<select id="cf_scale"><option value="">Choose\u2026</option>${SCALES.map(x => opt(x, x)).join('')}${P.scale && !SCALES.includes(P.scale) ? opt(P.scale, P.scale) : ''}</select></label>`}</div>`;
}
// Read the boxes back before a redraw or a save, so nothing typed is lost.
function readPick() { const v = (id, k) => { const el = $('#' + id); if (el) PICK[k] = el.value; };
  v('cf_brandt', 'brandT'); v('cf_kitt', 'kitT'); v('cf_body', 'body'); v('cf_scale', 'scale'); }
function pickChanged(k) {
  readPick(); PICK[k] = $('#cf_' + k).value;
  if (k === 'brand') { PICK.kit = ''; PICK.kitT = ''; }
  const el = $('#cf_pick'); if (el) { el.innerHTML = pickHTML(); $('#cf_' + k)?.focus({preventScroll: true}); }
}
// The fields to save, or a message saying what is missing.
function pickFields() {
  readPick(); const P = PICK, listed = isBrand(P.brand), kitT = P.kitT.trim(), brandT = P.brandT.trim();
  if (!P.brand) return {d: {brand: '', kit: '', body: P.body.trim(), typed: false, scale: P.scale, model: P.body.trim()}};
  if (listed && !P.kit) return {err: 'Choose the model, or Other to type it.'};
  if (listed && P.kit === '_other' && !kitT) return {err: 'Type the model.'};
  if (P.brand === '_custom' && !kitT) return {err: 'Enter the chassis used.'};
  if (P.brand === '_other' && !brandT && !kitT) return {err: 'Type the brand and model.'};
  const kit = listed && P.kit !== '_other' ? P.kit : kitT;
  return {d: truckFields({brand: P.brand === '_custom' ? CUSTOM : listed ? P.brand : brandT || OTHER, kit, body: P.body, scale: P.scale, keepScale: P.keep && P.keep.kit === P.kit ? P.keep.scale : ''})};
}
function carForm(c) {
  PICK = pickFrom(c);
  return `<div class="card carform" id="${c?.id ? 'carf_' + esc(c.id) : 'carf_new'}"><h3>${c?.id ? 'Edit truck' : 'Add a truck'}</h3>
    <div class="row wrap"><div class="grow"><label class="f">Name</label><input type="text" id="cf_name" maxlength="40" value="${esc(c?.name || '')}" placeholder="e.g. Blue Bronco or Turbo\u2019s TRX-4M"></div>
    <div><label class="f">Car number</label><input type="text" id="cf_num" maxlength="3" inputmode="numeric" style="width:90px" value="${esc(c?.number ?? (c?.id || GAR?.cars?.length ? '' : dflt()))}" placeholder="${esc(dflt())}"></div></div>
    <div id="cf_pick" style="margin-top:10px">${pickHTML()}</div>
    ${buildField(c)}
    <label class="f">Build details</label><textarea id="cf_notes" rows="3" maxlength="600" placeholder="Motor, tires, weights, upgrades…">${esc(c?.notes || '')}</textarea>
    <label class="f">Photo</label>${c?.photo ? `<img class="carphoto" src="${esc(c.photo)}" alt="">` : ''}<input type="file" id="cf_photo" accept="image/*">
    <p><button class="btn pri" data-a="carsave" data-id="${esc(c?.id || '')}">Save truck</button> <button class="btn" data-a="carcancel" data-id="${esc(c?.id || '')}">Cancel</button>${c?.id ? ` <button class="btn warn" data-a="cardel" data-id="${esc(c.id)}">Remove</button>` : ''}</p></div>`;
}
// Adding a truck from the registration form: the same boxes, without notes and photo (those can wait). A page never has
// this and My garage's form at once.
export function quickTruckHTML() {
  PICK = pickFrom(null);
  return `<div class="row wrap"><div class="grow"><label class="f" for="cf_name">Truck name</label><input type="text" id="cf_name" maxlength="40" placeholder="e.g. Blue Bronco"></div><div><label class="f" for="cf_num">Car number</label><input type="text" id="cf_num" maxlength="3" inputmode="numeric" style="width:90px"></div></div>
    <div id="cf_pick" style="margin-top:10px">${pickHTML()}</div>${buildField(null)}`;
}
export async function saveQuickTruck(uid) {
  const name = $('#cf_name').value.trim(), number = normNumber($('#cf_num').value), pick = pickFields(); if (!name) return {err: 'Give the truck a name.'};
  if (pick.err) return pick; if (number === null) return {err: numberError($('#cf_num').value)};
  const id = 'car' + Date.now().toString(36), d = {name: name.slice(0, 40), number, notes: '', ...pick.d, build: readBuild(), ts: Date.now()};
  await G.db().set(`profiles/${uid}/cars/${id}`, d); return {car: {id, ...d}};
}
// Car numbers are 1 to 999 now: older trucks with letters, a 0 or 4 digits are asked to change.
const badNote = () => { const bad = [...(GAR?.pr && normNumber(GAR.pr.carNumber) === null ? [`your default number (${GAR.pr.carNumber})`] : []), ...(GAR?.cars || []).filter(c => normNumber(c.number) === null).map(c => `${c.name} (${c.number})`)];
  return bad.length ? `<div class="note warnline"><b>Please pick a new car number</b> for ${bad.map(esc).join(', ')}. Car numbers are 1 to 999, digits only (04 becomes 4), and 666 isn\u2019t allowed. Registration asks for this too.</div>` : ''; };
const dupNote = () => (d => d.length ? `<div class="note">Two trucks have the same number: ${d.map(esc).join(', ')}. Give each truck its own number so judges and the scoreboard can tell them apart.</div>` : '')(dupNumbers(GAR?.cars || [], dflt()));
// Swap one element for new HTML, keeping whatever is on screen where it is.
function swap(el, html) { if (!el) return null; const t = document.createElement('div'); t.innerHTML = html.trim(); const n = t.firstElementChild; el.replaceWith(n); return n; }
function closeOpenForm() { const f = document.querySelector('.carform'); if (!f) return; const id = f.id.replace(/^carf_/, ''), c = GAR.cars.find(x => x.id === id);
  if (c) swap(f, carCard(c)); else { f.remove(); const ad = $('#addcar'); if (ad) ad.hidden = false; } }

// ---- opening the page ----
// What was loaded before (or is saved on this phone) shows at once and is checked behind it, so the page never waits in line
// behind other reads: every read shares one connection and is answered in turn. When that takes long or fails, the page
// says so and offers to try again.
const SLOW = 6000;   // ms before it says so
let VISIT = 0, LOAD = null, SAVING = 0, EDITS = 0;   // LOAD = {began, note} while something is missing
const onGarage = () => /^#\/me\/?$/.test(location.hash);
const orderCars = l => [...l].sort((a, b) => (a.ts || 0) - (b.ts || 0));
const same = (a, b) => JSON.stringify(a, sortKeys) === JSON.stringify(b, sortKeys);
const sortKeys = (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
const retryBtn = '<button class="btn sm" data-a="garretry">Try again</button>';
const secFail = what => `<p class="muted">${what} ${retryBtn}</p>`;
function driverOf(p, user) { const [first, ...rest] = (user.name || '').split(' ');
  return {first: p?.first ?? first ?? '', last: p?.last ?? rest.join(' '), carNumber: p?.carNumber ?? '', notifyReg: p?.notifyReg !== false}; }
function netNote(kind) {
  if (LOAD) LOAD.note = kind; const el = $('#garnet'); if (!el) return;
  const shown = !!$('#pf_first'), why = kind === 'fail' ? 'Couldn\u2019t reach the server.' : 'This is taking longer than usual.';
  el.innerHTML = !kind ? '' : kind === 'again' ? '<p class="muted">Trying again\u2026</p>' : `<div class="note">${shown ? `${why} This is what was loaded before.` : why} ${retryBtn}</div>`;
}

export async function profilePage(app) {
  const user = G.user();
  if (!user) { GAR = null; app.innerHTML = '<div class="card"><h1>My garage</h1><p>Sign in to keep your details, car number and trucks between events.</p><a class="btn pri" href="#/signin">Sign in</a></div>'; return; }
  if (GAR && GAR.uid !== user.uid) GAR = null;
  const v = ++VISIT, here = () => v === VISIT && G.user()?.uid === user.uid && onGarage();
  // The driver and cars are asked for before the rest of the page, so they are answered first.
  const loading = loadGarage(app, user, here);
  if (!GAR) app.innerHTML = '<div class="card"><h1>My garage</h1><p class="muted">Loading…</p><div id="garnet"></div></div>';
  else if (!$('#pf_first')) { GAR.giving = null; drawGarage(app, user, here); }
  await loading;
}
async function loadGarage(app, user, here) {
  const db = G.db(), path = `profiles/${user.uid}`, mine = LOAD = {began: Date.now(), note: ''};
  const slow = setTimeout(() => { if (here()) netNote('slow'); }, SLOW);
  // Nothing in memory: the phone's own copy, if it has one, while the server is asked.
  if (!GAR) Promise.all([db.peek(path), db.peekList(path + '/cars')]).then(([p, cars]) => { if (p && !GAR && here()) { showGarage(app, user, here, p, cars, !cars.length); if (mine.note) netNote(mine.note); } }).catch(() => {});
  try {
    for (;;) {
      const at = EDITS, [p, cars] = await Promise.all([db.fresh(path), db.listFresh(path + '/cars')]);
      if (!here()) return;
      if (SAVING || at !== EDITS) { await new Promise(r => setTimeout(r, 300)); continue; }   // saved something meanwhile: that answer may be from before
      showGarage(app, user, here, p, cars, false); if (LOAD === mine) LOAD = null; netNote(''); return;
    }
  } catch (e) { if (here()) netNote('fail'); } finally { clearTimeout(slow); }
}
// Put the driver and cars on the page. If it's there already, only what changed is redrawn, never over something being typed.
function showGarage(app, user, here, p, list, partial) {
  const pr = driverOf(p, user), cars = orderCars(list);
  if (!GAR) { GAR = {uid: user.uid, cars, pr, kids: p?.kids, partial, rec: {}, out: null, in: [], giving: null, hist: null}; drawGarage(app, user, here); return; }
  const was = GAR.pr, wasPartial = GAR.partial; GAR.pr = pr; GAR.kids = p?.kids; GAR.partial = partial;
  for (const [id, k] of [['pf_first', 'first'], ['pf_last', 'last'], ['pf_num', 'carNumber']]) { const el = $('#' + id); if (el && el.value === String(was[k])) el.value = pr[k]; }
  { const n = $('#pf_notify'); if (n && n.checked === was.notifyReg) n.checked = pr.notifyReg; }
  if (same(cars, GAR.cars) && was.carNumber === pr.carNumber && wasPartial === partial) return;
  GAR.cars = cars; refreshCars(); carRecords(); movedDraw();
}
// Redraw the cars, leaving alone one that has a form open.
function refreshCars() {
  if (!document.querySelector('.carform, .giveform')) return drawCars();
  for (const c of GAR.cars) { const el = document.getElementById('car_' + c.id); if (el && !el.querySelector('.giveform')) swap(el, carCard(c)); }
}
const histHTML = h => h.map(({c, rows}) => `<div class="card"><b><a href="#/c/${c.id}/results">${esc(c.name)}</a></b> <span class="sub">${esc(eventStart(c) || '')}</span>
    ${rows.map(r => `<div class="deck row"><div class="grow">${esc(r.class)} <span class="sub">${esc(r.display)}${r.car ? ' · ' + esc(r.car) : ''}</span></div>
      <span>${r.total != null ? `${r.total} pts · ${G.fmtTime(r.timeMs)}${r.place ? ` · <b>${ord(r.place)}</b> of ${r.of}` : ''}${r.link ? ` · <a href="${esc(r.link)}">Report</a>` : ''}` : '<span class="muted">no score</span>'}</span></div>`).join('') || '<p class="muted">Registered, no runs yet.</p>'}</div>`).join('') || '<p class="muted">No events yet.</p>';
function carRecords() {
  if (!GAR.hist) return;
  GAR.cars.forEach(c => { const mine = GAR.hist.flatMap(x => x.rows).filter(r => r.carId === c.id && r.total != null), wins = mine.filter(r => r.place === 1).length, el = $('#carrec_' + c.id);
    GAR.rec[c.id] = mine.length ? `${mine.length} run${mine.length > 1 ? 's' : ''}${wins ? ` · ${wins} win${wins > 1 ? 's' : ''}` : ''} · best ${Math.min(...mine.map(r => r.total))} pts` : 'No scored runs yet'; if (el) el.textContent = GAR.rec[c.id]; });
}
function drawGarage(app, user, here) {
  const pr = GAR.pr;
  app.innerHTML = `<h1>My garage</h1><p><a class="btn" href="#/me/stats">My stats</a> <a class="btn" href="#/me/badges">Badges</a> <a class="btn" href="#/me/goals">Goals</a> <a class="btn" href="#/me/trucks">Compare trucks</a> <a class="btn" href="#/me/rivals">Rivals</a> <a class="btn" href="#/me/card">Driver card</a></p><div id="garnet"></div><div id="rivalnote"></div><div id="incoming">${incomingHTML()}</div>
  <div class="card"><h2>Driver</h2><p class="sub">Filled in for you when you register for an event.</p>
    <div class="row wrap"><div><label class="f">First name</label><input type="text" id="pf_first" maxlength="40" value="${esc(pr.first)}"></div><div><label class="f">Last name</label><input type="text" id="pf_last" maxlength="40" value="${esc(pr.last)}"></div>
    <div><label class="f">Default car number</label><input type="text" id="pf_num" maxlength="3" inputmode="numeric" style="width:90px" value="${esc(pr.carNumber)}"></div></div>
    <p class="sub">Each truck below can have its own number. This one is used for a truck without a number, or when no truck is picked.</p>
    <label class="f"><input type="checkbox" id="pf_notify" ${pr.notifyReg ? 'checked' : ''}> Tell me when registration opens for competitions I’ve entered before (email, and a phone alert if alerts are on)</label>
    <p><button class="btn pri" data-a="pfsave">Save</button></p></div>
  <h2>My prizes</h2><div id="myprizes"><p class="muted">Loading…</p></div>
  <div id="orgpay"></div>
  <h2>Trucks</h2>
  <div id="badnote">${badNote()}</div><div id="dupnote">${dupNote()}</div><div id="matchnote">${matchNote()}</div>
  <div id="movednote"></div>
  <div id="carsort">${sortBar()}</div>
  <div class="cars">${carsHTML()}</div>
  <p id="addcar"><button class="btn" data-a="caradd">+ Add a truck</button></p>
  <h2>My events</h2><div id="hist">${GAR.hist ? histHTML(GAR.hist) : '<p class="muted">Loading your results…</p>'}</div><div id="walkask"></div>`;
  movedDraw(); newVisit(); garageRest(user, here);
}
// Everything below the driver and cars loads by itself, and one part that fails never holds up another.
function garageRest(user, here) {
  const uid = user.uid, mine = () => here() && GAR?.uid === uid, el = s => (mine() ? $(s) : null);
  loadTransfers(user).then(tr => { if (!tr || !mine()) return;
    GAR.out = tr.out; GAR.in = tr.inc; if (tr.gone.length) GAR.cars = GAR.cars.filter(c => !tr.gone.includes(c.id));
    refreshCars(); const i = $('#incoming'); if (i) i.innerHTML = incomingHTML(); }).catch(() => {});
  renderWalkAsk($('#walkask'), uid, `${GAR.pr.first} ${GAR.pr.last}`.trim(), GAR.kids).catch(() => {});
  // Whether they run a competition can become known a moment after the page is up.
  const pay = () => { const o = el('#orgpay'); if (!o || o.firstChild || !G.isOrg?.()) return !!o?.firstChild; o.innerHTML = payCodesHTML(); renderPayCodes(uid).catch(() => {}); return true; };
  if (!pay()) { const off = G.onComps(() => { if (!mine() || pay()) off(); }); }
  const late = (s, what) => setTimeout(() => { const x = el(s); if (x) x.innerHTML = secFail(what); }, SLOW * 2);
  eventsReady().then(() => {
    const mp = el('#myprizes'); if (mp) { const t = late('#myprizes', 'Your prizes are taking a while.');
      renderMyPrizes(mp, {db: G.db(), uid, esc, toast: G.toast, contests: G.contests}).catch(() => { mp.innerHTML = secFail('Couldn\u2019t load your prizes.'); }).finally(() => clearTimeout(t)); }
    if (!mine()) return;
    const t = GAR.hist ? 0 : late('#hist', 'Your results are taking a while.');
    history(uid).then(h => { if (!GAR || GAR.uid !== uid) return; GAR.hist = h; if (!mine()) return; movedDraw(); carRecords(); const x = $('#hist'), html = histHTML(h); if (x) x.innerHTML = html; })
      .catch(() => { const x = el('#hist'); if (x && !GAR.hist) x.innerHTML = secFail('Couldn\u2019t load your results.'); }).finally(() => clearTimeout(t));
  });
}
// The list of events comes from a live feed; right after the app opens it may not be here yet.
const eventsReady = () => new Promise(ok => { if (G.contestsReady()) return ok(); const off = G.onContests(() => { off(); ok(); }); });

// Try again: drop the connection the phone may be holding on to and start a new one, then ask for everything once more.
async function retryGarage() {
  const app = $('#app'), user = G.user(); if (!app || !user || !onGarage()) return;
  const v = ++VISIT, here = () => v === VISIT && G.user()?.uid === user.uid && onGarage();
  netNote('again'); forgetEvents();
  await Promise.race([Promise.resolve(G.db().reconnect?.()).catch(() => {}), new Promise(r => setTimeout(r, 2000))]);
  if (!here()) return;
  const had = !!GAR && !!$('#pf_first'), loading = loadGarage(app, user, here);
  if (had) garageRest(user, here);
  await loading;
}
// Back from the background, or the signal is back, while something is still missing: try again without being asked.
function watchResume() {
  const go = () => { if (!document.hidden && LOAD && onGarage() && (['slow', 'fail'].includes(LOAD.note) || Date.now() - LOAD.began > SLOW)) retryGarage(); };
  document.addEventListener('visibilitychange', go); addEventListener('online', go);
}

// A truck's number, or the driver's default number when the truck has none.
export const carNum = (c, dflt) => String(c?.number || dflt || '');
function dupNumbers(cars, dflt) {
  const seen = {}; cars.forEach(c => { const n = carNum(c, dflt); if (n) seen[n] = [...(seen[n] || []), c.name]; });
  return Object.entries(seen).filter(([, l]) => l.length > 1).map(([n, l]) => `#${n} (${l.join(', ')})`);
}


// While one of these saves, an answer from the server may still be from before it, so loadGarage asks again.
const SAVES = ['pfsave', 'carsave', 'carok', 'cardel', 'giveaccept'];
export async function profileClick(a, t) {
  if (!SAVES.includes(a)) return garageClick(a, t);
  SAVING++; EDITS++; try { return await garageClick(a, t); } finally { SAVING--; EDITS++; }
}
async function garageClick(a, t) {
  const user = G.user(); if (!user) return false;
  if (a === 'garretry') { retryGarage(); return true; }
  if (a === 'pfsave') {
    const num = normNumber($('#pf_num').value); if (num === null) { G.toast(numberError($('#pf_num').value)); return true; }
    G.hello?.($('#pf_first').value, $('#pf_last').value);
    const d = {first: $('#pf_first').value.trim().slice(0, 40), last: $('#pf_last').value.trim().slice(0, 40), carNumber: num, notifyReg: !!$('#pf_notify')?.checked};
    await saveProfile(user.uid, d); if (GAR) GAR.pr = d;
    G.toast('Saved. It will be filled in next time you register.'); return true;
  }
  const redrawCar = id => { const c = GAR.cars.find(x => x.id === id); if (c) swap($('#car_' + id), carCard(c)); };
  if (a === 'givestart') { GAR.giving = t.dataset.id; redrawCar(t.dataset.id); $('#gv_email')?.focus(); return true; }
  if (a === 'givestop') { const id = GAR.giving; GAR.giving = null; redrawCar(id); return true; }
  if (a === 'givesend') {
    const c = GAR.cars.find(x => x.id === t.dataset.id), to = String($('#gv_email')?.value || '').trim().toLowerCase(), hide = !!$('#gv_hide')?.checked; if (!c) return true;
    if (!validEmail(to)) { G.toast('Enter the email they sign in with.'); return true; }
    if (to === String(user.email || '').toLowerCase()) { G.toast('That\u2019s your own email.'); return true; }
    const me = `${GAR.pr.first || ''} ${GAR.pr.last ? GAR.pr.last[0] + '.' : ''}`.trim();
    const mine = [...pedigreeFrom((GAR.hist || []).flatMap(x => x.rows.map(r => ({...r, c: x.c}))), G.contests(), c.id, hide ? '' : me, eventStart), ...await truckHistory(user.uid, c.id, hide ? '' : me)];
    const id = 'tr' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const rec = {fromUid: user.uid, fromName: hide ? '' : me, toEmail: to, carId: c.id, car: {name: c.name || '', number: c.number || '', model: c.model || '', brand: c.brand || '', kit: c.kit || '', body: c.body || '', typed: !!c.typed, scale: c.scale || '', build: c.build || '', notes: c.notes || '', photo: c.photo || '', photoAt: c.photo ? photoDate(c) : 0}, pedigree: mergePedigree(c.pedigree, mine), status: 'offered', at: Date.now()};
    try { await G.db().set('transfers/' + id, rec, false); } catch (e) { G.toast('Could not send: ' + (e.message || e)); return true; }
    GAR.out = [...(GAR.out || []), {id, ...rec}]; GAR.giving = null; redrawCar(c.id); G.toast(`Offered to ${to}. Tell them to open My garage to accept.`); return true;
  }
  if (a === 'givecancel') { const o = (GAR.out || []).find(x => x.id === t.dataset.id); if (!o) return true;
    if (o.status === 'offered') await G.db().set('transfers/' + o.id, {status: 'cancelled'}); else await G.db().del('transfers/' + o.id);
    GAR.out = GAR.out.filter(x => x.id !== o.id); redrawCar(o.carId); return true; }
  if (a === 'giveaccept' || a === 'givedecline') {
    const x = (GAR.in || []).find(y => y.id === t.dataset.id); if (!x) return true;
    if (a === 'giveaccept') {
      if (formOpen()) return true;
      if (GAR.cars.some(c => c.id === x.carId)) { G.toast('That truck is already in your garage.'); return true; }
      const car = {...x.car, ts: Date.now(), pedigree: x.pedigree || [], from: x.fromName || ''}; if (normNumber(car.number) === null) car.number = '';
      try { await G.db().set(`profiles/${user.uid}/cars/${x.carId}`, car, false); await G.db().set('transfers/' + x.id, {status: 'accepted', acceptedAt: Date.now()}); }
      catch (e) { G.toast('Could not add it: ' + (e.message || e)); return true; }
      GAR.cars = [...GAR.cars, {...car, id: x.carId}]; drawCars(x.carId);
      G.toast(`${car.name} is in your garage. Its number came with it: change it if it isn\u2019t yours.`);
    } else await G.db().set('transfers/' + x.id, {status: 'declined'});
    x.status = a === 'giveaccept' ? 'accepted' : 'declined'; const el = $('#incoming'); if (el) el.innerHTML = incomingHTML(); return true;
  }
  if (a === 'caradd') { closeOpenForm(); const ad = $('#addcar'); if (ad) { ad.insertAdjacentHTML('beforebegin', carForm(null)); ad.hidden = true; } $('#cf_name')?.focus({preventScroll: true}); return true; }
  if (a === 'caredit') { closeOpenForm(); const c = GAR?.cars.find(x => x.id === t.dataset.id); if (c) swap($('#car_' + c.id), carForm(c)); return true; }
  if (a === 'cardir') { setSort({desc: !SORT.desc}); return true; }
  if (a === 'carscale') { readPick(); PICK.keep = null; $('#cf_pick').innerHTML = pickHTML(); return true; }
  if (a === 'carok') {
    const c = GAR.cars.find(x => x.id === t.dataset.id), m = pendingMatch(c); if (!m || formOpen()) return true;
    const d = truckFields({...m, keepScale: t.dataset.use === 'mine' ? c.scale : ''}); t.disabled = true;
    try { await G.db().set(`profiles/${user.uid}/cars/${c.id}`, d); } catch (e) { t.disabled = false; throw e; }
    GAR.cars = GAR.cars.map(x => x.id === c.id ? {...x, ...d} : x); drawCars(c.id); G.toast('Thanks, that\u2019s saved.'); cardFollows(GAR.cars.find(x => x.id === c.id)); return true;
  }
  if (a === 'carcancel') { closeOpenForm(); return true; }
  if (a === 'cardel') { if (!confirm('Remove this truck from your garage? Past results keep its name.')) return true;
    try { await dropTruckCard(user.uid, t.dataset.id); } catch (e) { G.toast('Couldn\u2019t take down its share card, so the truck is still here. Try again when you have a signal.'); return true; }
    await G.db().del(`profiles/${user.uid}/cars/${t.dataset.id}`); GAR.cars = GAR.cars.filter(x => x.id !== t.dataset.id); drawCars(); G.toast('Truck removed.'); return true; }
  if (a === 'carsave') {
    const name = $('#cf_name').value.trim(); if (!name) { G.toast('Give the truck a name.'); return true; }
    const pick = pickFields(); if (pick.err) { G.toast(pick.err); return true; }
    const old = t.dataset.id, id = old || 'car' + Date.now().toString(36), f = $('#cf_photo').files[0], d = {name: name.slice(0, 40), number: normNumber($('#cf_num').value), notes: $('#cf_notes').value.trim().slice(0, 600), ...pick.d, build: readBuild(), ...(old ? {} : {ts: Date.now()})};
    if (d.number === null) { G.toast(numberError($('#cf_num').value)); return true; }
    if (f) { try { d.photo = await shrinkPhoto(f); d.photoAt = Date.now(); } catch (e) { G.toast(e.message); return true; } }
    t.disabled = true; t.textContent = 'Saving\u2026';
    try { await G.db().set(`profiles/${user.uid}/cars/${id}`, d); } catch (e) { t.disabled = false; t.textContent = 'Save truck'; throw e; }
    const c = {...(GAR.cars.find(x => x.id === id) || {}), ...d, id};
    GAR.cars = old ? GAR.cars.map(x => x.id === id ? c : x) : [...GAR.cars, c];
    document.querySelector('.carform')?.remove(); const ad = $('#addcar'); if (ad) ad.hidden = false; drawCars(id);
    G.toast('Truck saved.'); if (old) cardFollows(c); return true;
  }
  return false;
}
