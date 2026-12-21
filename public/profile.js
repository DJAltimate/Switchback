import {eventStart} from './lib/regwindow.js';
import {normNumber, numberError} from './lib/numbers.js';
import {pedigreeFrom, mergePedigree, pedigreeLine, pedigreeSummary, validEmail} from './lib/pedigree.js';
import {enteredEvents, runLink, truckHistory} from './mystats.js';
import {renderMyPrizes} from './myprizes.js';
import {payCodesHTML, renderPayCodes} from './payments.js';
// Driver profile and garage (#/me): name and car number that carry over between events, a garage of cars
// with photos and build notes, and every past run, by event and by car.
// profiles/{uid} = {first, last, carNumber, notifyReg, updatedAt}; profiles/{uid}/cars/{carId} = {name, number, model, scale, notes, photo, ts}
// Each truck has its own car number; the driver's number is the default for a truck that has none.
let G = {};
export function initProfile(deps) { G = deps; }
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
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      let q = 0.8, d = c.toDataURL(type, q); if (type === 'image/png' && d.length > 250000) type = 'image/jpeg'; while (d.length > 250000 && q > 0.3) { q -= 0.1; d = c.toDataURL(type === 'image/png' ? 'image/jpeg' : type, q); } ok(d); };
    img.onerror = () => no(new Error('That file isn’t a photo this browser can read.')); img.src = url;
  });
}

// Past events: every contest this person registered for, with their runs and results.
async function history(uid) {
  const out = [];
  for (const {contest: c, entry: e, results} of await enteredEvents(uid)) {
    // Every class they entered is final: the saved results have it all. Otherwise read the event's runs and scores.
    const saved = results.flatMap(d => (d.rows || []).filter(r => r.uid === uid).map(r => ({class: d.name, display: r.name, car: r.carName, carId: r.carId, total: r.total, timeMs: r.timeMs, place: r.place, of: d.rows.length, classId: d.classId, link: runLink(c.id, d.classId, r.runId)})));
    const want = Object.entries(e.counts || {}).filter(([, n]) => Number(n) > 0);
    if (want.length && want.every(([k, n]) => saved.filter(r => r.classId === k).length >= Number(n))) { out.push({c, e, rows: saved}); continue; }
    let runs = [], scores = [];
    try { runs = (await G.db().list(`contests/${c.id}/runs`)).filter(r => r.uid === uid); scores = await G.db().list(`contests/${c.id}/scores`); } catch (x) {}
    const rows = runs.map(r => { const s = scores.find(x => (x.runId || x.id) === r.id && x.status === 'final'), k = (c.classes || []).find(x => x.id === r.classId) || {};
      const ranked = s ? G.rankClass(scores.filter(x => x.classId === r.classId && x.status === 'final')) : [], me = ranked.find(x => (x.runId || x.id) === r.id);
      return {class: k.name || '', display: r.display, car: r.carName || e.cars?.[r.classId]?.name || '', carId: r.carId || e.cars?.[r.classId]?.id || '', total: s?.total, timeMs: s?.timeMs, place: me?.rank, of: ranked.length, link: results.some(d => (d.rows || []).some(x => x.runId === r.id)) ? runLink(c.id, r.classId, r.id) : ''}; });
    out.push({c, e, rows});
  }
  return out;
}
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

// The garage's cars are drawn and swapped one card at a time, so the page never jumps:
// Edit turns that card into the form in place, Save and Cancel turn it back.
let GAR = null;
const dflt = () => GAR?.pr?.carNumber || '';
function carCard(c) {
  return `<div class="card car" id="car_${esc(c.id)}">${c.photo ? `<img class="carphoto" src="${esc(c.photo)}" alt="">` : '<div class="carphoto none">\u{1F699}</div>'}
    <div class="grow"><b>${carNum(c, dflt()) ? `<span class="carnum">#${esc(carNum(c, dflt()))}</span> ` : ''}${esc(c.name)}</b><div class="sub">${esc([c.model, c.scale ? c.scale + ' scale' : ''].filter(Boolean).join(' \u00b7 '))}</div>${c.notes ? `<div class="carnotes">${esc(c.notes)}</div>` : ''}<div class="sub" id="carrec_${esc(c.id)}">${esc(GAR?.rec?.[c.id] || '')}</div></div>
    ${c.pedigree?.length ? `<details class="pedigree"><summary>Pedigree: ${esc(pedigreeSummary(c.pedigree))}</summary>${c.pedigree.map(p => `<div class="sub">${esc(pedigreeLine(p))}</div>`).join('')}</details>` : ''}
    <div class="sub"><a href="#/me/truck/${esc(c.id)}">Truck history</a></div>
    ${giveBit(c)}</div>
    <div class="col"><button class="btn sm" data-a="caredit" data-id="${esc(c.id)}">Edit</button></div></div>`;
}
// ---- giving a truck to someone else ----
// transfers/{id} = {fromUid, fromName, toEmail, carId, car, pedigree, status: offered | accepted | declined | cancelled | done, at}.
// The new owner accepts in their garage; the truck keeps its id, so its Best in Show win this season goes with it.
const offerOf = c => (GAR?.out || []).find(x => x.carId === c.id && ['offered', 'declined'].includes(x.status));
function giveBit(c) {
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
const once = (field, val) => new Promise(res => { let u = null, done = false; const t = setTimeout(() => { if (!done) { done = true; res([]); } }, 8000);
  u = G.db().watchWhere('transfers', field, val, l => { if (done) return; done = true; clearTimeout(t); res(l || []); setTimeout(() => u?.(), 0); }); });
async function loadTransfers(user) {
  const [out, inc] = await Promise.all([once('fromUid', user.uid), user.email ? once('toEmail', String(user.email).toLowerCase()) : []]);
  // A truck the other person accepted leaves this garage.
  for (const x of out.filter(x => x.status === 'accepted')) { await G.db().del(`profiles/${user.uid}/cars/${x.carId}`).catch(() => {}); await G.db().set('transfers/' + x.id, {status: 'done'}).catch(() => {}); }
  return {out: out.filter(x => x.status !== 'accepted'), inc};
}
function carForm(c) {
  return `<div class="card carform" id="${c?.id ? 'carf_' + esc(c.id) : 'carf_new'}"><h3>${c?.id ? 'Edit car' : 'Add a car'}</h3>
    <div class="row wrap"><div class="grow"><label class="f">Name</label><input id="cf_name" maxlength="40" value="${esc(c?.name || '')}" placeholder="e.g. Blue Bronco or Turbo\u2019s TRX-4M"></div>
    <div><label class="f">Car number</label><input id="cf_num" maxlength="3" inputmode="numeric" style="width:90px" value="${esc(c?.number ?? (c?.id || GAR?.cars?.length ? '' : dflt()))}" placeholder="${esc(dflt())}"></div></div>
    <label class="f">Make and model</label><input id="cf_model" maxlength="60" value="${esc(c?.model || '')}" placeholder="e.g. Axial SCX24 Bronco">
    <label class="f">Scale <span class="muted">(for the Show and Shine)</span></label><select id="cf_scale"><option value="">Not set</option>${['1/18', '1/24', '1/30'].map(x => `<option ${c?.scale === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <label class="f">Build details</label><textarea id="cf_notes" rows="3" maxlength="600" placeholder="Motor, tires, weights, upgrades…">${esc(c?.notes || '')}</textarea>
    <label class="f">Photo</label>${c?.photo ? `<img class="carphoto" src="${esc(c.photo)}" alt="">` : ''}<input type="file" id="cf_photo" accept="image/*">
    <p><button class="btn pri" data-a="carsave" data-id="${esc(c?.id || '')}">Save car</button> <button class="btn" data-a="carcancel" data-id="${esc(c?.id || '')}">Cancel</button>${c?.id ? ` <button class="btn warn" data-a="cardel" data-id="${esc(c.id)}">Remove</button>` : ''}</p></div>`;
}
// Car numbers are 1 to 999 now: older trucks with letters, a 0 or 4 digits are asked to change.
const badNote = () => { const bad = [...(GAR?.pr && normNumber(GAR.pr.carNumber) === null ? [`your default number (${GAR.pr.carNumber})`] : []), ...(GAR?.cars || []).filter(c => normNumber(c.number) === null).map(c => `${c.name} (${c.number})`)];
  return bad.length ? `<div class="note warnline"><b>Please pick a new car number</b> for ${bad.map(esc).join(', ')}. Car numbers are 1 to 999, digits only (04 becomes 4), and 666 isn\u2019t allowed. Registration asks for this too.</div>` : ''; };
const dupNote = () => (d => d.length ? `<div class="note">Two trucks have the same number: ${d.map(esc).join(', ')}. Give each truck its own number so judges and the scoreboard can tell them apart.</div>` : '')(dupNumbers(GAR?.cars || [], dflt()));
// Swap one element for new HTML, keeping whatever is on screen where it is.
function swap(el, html) { if (!el) return null; const t = document.createElement('div'); t.innerHTML = html.trim(); const n = t.firstElementChild; el.replaceWith(n); return n; }
function closeOpenForm() { const f = document.querySelector('.carform'); if (!f) return; const id = f.id.replace(/^carf_/, ''), c = GAR.cars.find(x => x.id === id);
  if (c) swap(f, carCard(c)); else { f.remove(); const ad = $('#addcar'); if (ad) ad.hidden = false; } }

export async function profilePage(app) {
  const user = G.user();
  if (!user) { app.innerHTML = '<div class="card"><h1>My garage</h1><p>Sign in to keep your details, car number and cars between events.</p><a class="btn pri" href="#/signin">Sign in</a></div>'; return; }
  if (!app.querySelector('.cars')) app.innerHTML = '<div class="card"><h1>My garage</h1><p class="muted">Loading…</p></div>';   // a redraw keeps the page (and its scroll) until the new one is ready
  const [p, tr] = await Promise.all([loadProfile(user.uid), loadTransfers(user)]), cars = await loadCars(user.uid);
  const [first, ...rest] = (user.name || '').split(' '), pr = {first: p?.first ?? first ?? '', last: p?.last ?? rest.join(' '), carNumber: p?.carNumber ?? '', notifyReg: p?.notifyReg !== false};
  GAR = {cars, pr, rec: GAR?.rec || {}, out: tr.out, in: tr.inc, giving: null, hist: GAR?.hist || []};
  app.innerHTML = `<h1>My garage</h1><p><a class="btn" href="#/me/stats">My stats</a> <a class="btn" href="#/me/trucks">Compare trucks</a></p><div id="incoming">${incomingHTML()}</div>
  <div class="card"><h2>Driver</h2><p class="sub">Filled in for you when you register for an event.</p>
    <div class="row wrap"><div><label class="f">First name</label><input id="pf_first" maxlength="40" value="${esc(pr.first)}"></div><div><label class="f">Last name</label><input id="pf_last" maxlength="40" value="${esc(pr.last)}"></div>
    <div><label class="f">Default car number</label><input id="pf_num" maxlength="3" inputmode="numeric" style="width:90px" value="${esc(pr.carNumber)}"></div></div>
    <p class="sub">Each truck below can have its own number. This one is used for a truck without a number, or when no truck is picked.</p>
    <label class="f"><input type="checkbox" id="pf_notify" ${pr.notifyReg ? 'checked' : ''}> Tell me when registration opens for competitions I’ve entered before (email, and a phone alert if alerts are on)</label>
    <p><button class="btn pri" data-a="pfsave">Save</button></p></div>
  <h2>My prizes</h2><div id="myprizes"><p class="muted">Loading…</p></div>
  ${G.isOrg?.() ? payCodesHTML() : ''}
  <h2>Cars</h2>
  <div id="badnote">${badNote()}</div><div id="dupnote">${dupNote()}</div>
  <div class="cars">${cars.map(carCard).join('') || '<p class="muted" id="nocars">No cars yet.</p>'}</div>
  <p id="addcar"><button class="btn" data-a="caradd">+ Add a car</button></p>
  <h2>My events</h2><div id="hist"><p class="muted">Loading your results…</p></div>`;
  if (G.isOrg?.()) renderPayCodes(user.uid).catch(() => {});
  { const mp = $('#myprizes'); if (mp) renderMyPrizes(mp, {db: G.db(), uid: user.uid, esc, toast: G.toast, contests: G.contests}).catch(() => { mp.innerHTML = '<p class="muted">Couldn\u2019t load your prizes.</p>'; }); }
  const h = await history(user.uid);
  GAR.hist = h;
  const el = $('#hist'); if (!el) return;
  el.innerHTML = h.map(({c, rows}) => `<div class="card"><b><a href="#/c/${c.id}/results">${esc(c.name)}</a></b> <span class="sub">${esc(eventStart(c) || '')}</span>
    ${rows.map(r => `<div class="deck row"><div class="grow">${esc(r.class)} <span class="sub">${esc(r.display)}${r.car ? ' · ' + esc(r.car) : ''}</span></div>
      <span>${r.total != null ? `${r.total} pts · ${G.fmtTime(r.timeMs)}${r.place ? ` · <b>${ord(r.place)}</b> of ${r.of}` : ''}${r.link ? ` · <a href="${esc(r.link)}">Report</a>` : ''}` : '<span class="muted">no score</span>'}</span></div>`).join('') || '<p class="muted">Registered, no runs yet.</p>'}</div>`).join('') || '<p class="muted">No events yet.</p>';
  // each car's record
  cars.forEach(c => { const mine = h.flatMap(x => x.rows).filter(r => r.carId === c.id && r.total != null), wins = mine.filter(r => r.place === 1).length, el = $('#carrec_' + c.id);
    GAR.rec[c.id] = mine.length ? `${mine.length} run${mine.length > 1 ? 's' : ''}${wins ? ` · ${wins} win${wins > 1 ? 's' : ''}` : ''} · best ${Math.min(...mine.map(r => r.total))} pts` : 'No scored runs yet'; if (el) el.textContent = GAR.rec[c.id]; });
}

// A truck's number, or the driver's default number when the truck has none.
export const carNum = (c, dflt) => String(c?.number || dflt || '');
function dupNumbers(cars, dflt) {
  const seen = {}; cars.forEach(c => { const n = carNum(c, dflt); if (n) seen[n] = [...(seen[n] || []), c.name]; });
  return Object.entries(seen).filter(([, l]) => l.length > 1).map(([n, l]) => `#${n} (${l.join(', ')})`);
}


export async function profileClick(a, t, app) {
  const user = G.user(); if (!user) return false;
  if (a === 'pfsave') {
    const num = normNumber($('#pf_num').value); if (num === null) { G.toast(numberError($('#pf_num').value)); return true; }
    G.hello?.($('#pf_first').value, $('#pf_last').value);
    await saveProfile(user.uid, {first: $('#pf_first').value.trim().slice(0, 40), last: $('#pf_last').value.trim().slice(0, 40), carNumber: num, notifyReg: !!$('#pf_notify')?.checked});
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
    const rec = {fromUid: user.uid, fromName: hide ? '' : me, toEmail: to, carId: c.id, car: {name: c.name || '', number: c.number || '', model: c.model || '', scale: c.scale || '', notes: c.notes || '', photo: c.photo || ''}, pedigree: mergePedigree(c.pedigree, mine), status: 'offered', at: Date.now()};
    try { await G.db().set('transfers/' + id, rec, false); } catch (e) { G.toast('Could not send: ' + (e.message || e)); return true; }
    GAR.out = [...(GAR.out || []), {id, ...rec}]; GAR.giving = null; redrawCar(c.id); G.toast(`Offered to ${to}. Tell them to open My garage to accept.`); return true;
  }
  if (a === 'givecancel') { const o = (GAR.out || []).find(x => x.id === t.dataset.id); if (!o) return true;
    if (o.status === 'offered') await G.db().set('transfers/' + o.id, {status: 'cancelled'}); else await G.db().del('transfers/' + o.id);
    GAR.out = GAR.out.filter(x => x.id !== o.id); redrawCar(o.carId); return true; }
  if (a === 'giveaccept' || a === 'givedecline') {
    const x = (GAR.in || []).find(y => y.id === t.dataset.id); if (!x) return true;
    if (a === 'giveaccept') {
      if (GAR.cars.some(c => c.id === x.carId)) { G.toast('That truck is already in your garage.'); return true; }
      const car = {...x.car, ts: Date.now(), pedigree: x.pedigree || [], from: x.fromName || ''}; if (normNumber(car.number) === null) car.number = '';
      try { await G.db().set(`profiles/${user.uid}/cars/${x.carId}`, car, false); await G.db().set('transfers/' + x.id, {status: 'accepted', acceptedAt: Date.now()}); }
      catch (e) { G.toast('Could not add it: ' + (e.message || e)); return true; }
      GAR.cars = [...GAR.cars, {...car, id: x.carId}]; $('#nocars')?.remove(); $('.cars')?.insertAdjacentHTML('beforeend', carCard({...car, id: x.carId}));
      G.toast(`${car.name} is in your garage. Its number came with it: change it if it isn\u2019t yours.`);
    } else await G.db().set('transfers/' + x.id, {status: 'declined'});
    x.status = a === 'giveaccept' ? 'accepted' : 'declined'; const el = $('#incoming'); if (el) el.innerHTML = incomingHTML(); return true;
  }
  if (a === 'caradd') { closeOpenForm(); const ad = $('#addcar'); if (ad) { ad.insertAdjacentHTML('beforebegin', carForm(null)); ad.hidden = true; } $('#cf_name')?.focus({preventScroll: true}); return true; }
  if (a === 'caredit') { closeOpenForm(); const c = GAR?.cars.find(x => x.id === t.dataset.id); if (c) swap($('#car_' + c.id), carForm(c)); return true; }
  if (a === 'carcancel') { closeOpenForm(); return true; }
  if (a === 'cardel') { if (!confirm('Remove this car from your garage? Past results keep its name.')) return true;
    await G.db().del(`profiles/${user.uid}/cars/${t.dataset.id}`); GAR.cars = GAR.cars.filter(x => x.id !== t.dataset.id); document.getElementById('carf_' + t.dataset.id)?.remove();
    const dn = $('#dupnote'); if (dn) dn.innerHTML = dupNote(); G.toast('Car removed.'); return true; }
  if (a === 'carsave') {
    const name = $('#cf_name').value.trim(); if (!name) { G.toast('Give the car a name.'); return true; }
    const old = t.dataset.id, id = old || 'car' + Date.now().toString(36), f = $('#cf_photo').files[0], d = {name: name.slice(0, 40), number: normNumber($('#cf_num').value), model: $('#cf_model').value.trim().slice(0, 60), notes: $('#cf_notes').value.trim().slice(0, 600), scale: $('#cf_scale').value, ...(old ? {} : {ts: Date.now()})};
    if (d.number === null) { G.toast(numberError($('#cf_num').value)); return true; }
    if (f) { try { d.photo = await shrinkPhoto(f); d.photoAt = Date.now(); } catch (e) { G.toast(e.message); return true; } }
    t.disabled = true; t.textContent = 'Saving\u2026';
    try { await G.db().set(`profiles/${user.uid}/cars/${id}`, d); } catch (e) { t.disabled = false; t.textContent = 'Save car'; throw e; }
    const c = {...(GAR.cars.find(x => x.id === id) || {}), ...d, id};
    GAR.cars = old ? GAR.cars.map(x => x.id === id ? c : x) : [...GAR.cars, c];
    const form = document.querySelector('.carform');
    if (old) swap(form, carCard(c));
    else { form?.remove(); $('#nocars')?.remove(); $('.cars')?.insertAdjacentHTML('beforeend', carCard(c)); const ad = $('#addcar'); if (ad) ad.hidden = false; }
    const dn = $('#dupnote'); if (dn) dn.innerHTML = dupNote();
    G.toast('Car saved.'); return true;
  }
  return false;
}
