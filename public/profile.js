import {eventStart} from './lib/regwindow.js';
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
  for (const c of G.contests().slice().sort((a, b) => String(eventStart(b) || '').localeCompare(String(eventStart(a) || '')))) {
    let e = null; try { e = await G.db().get(`contests/${c.id}/entries/${uid}`); } catch (x) {}
    if (!e) continue;
    let runs = [], scores = [];
    try { runs = (await G.db().list(`contests/${c.id}/runs`)).filter(r => r.uid === uid); scores = await G.db().list(`contests/${c.id}/scores`); } catch (x) {}
    const rows = runs.map(r => { const s = scores.find(x => (x.runId || x.id) === r.id && x.status === 'final'), k = (c.classes || []).find(x => x.id === r.classId) || {};
      const ranked = s ? G.rankClass(scores.filter(x => x.classId === r.classId && x.status === 'final')) : [], me = ranked.find(x => (x.runId || x.id) === r.id);
      return {class: k.name || '', display: r.display, car: r.carName || e.cars?.[r.classId]?.name || '', carId: r.carId || e.cars?.[r.classId]?.id || '', total: s?.total, timeMs: s?.timeMs, place: me?.rank, of: ranked.length}; });
    out.push({c, e, rows});
  }
  return out;
}
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

export async function profilePage(app) {
  const user = G.user();
  if (!user) { app.innerHTML = '<div class="card"><h1>My garage</h1><p>Sign in to keep your details, car number and cars between events.</p><a class="btn pri" href="#/signin">Sign in</a></div>'; return; }
  if (!app.querySelector('.cars')) app.innerHTML = '<div class="card"><h1>My garage</h1><p class="muted">Loading…</p></div>';   // a redraw keeps the page (and its scroll) until the new one is ready
  const [p, cars] = await Promise.all([loadProfile(user.uid), loadCars(user.uid)]);
  const [first, ...rest] = (user.name || '').split(' '), pr = {first: p?.first ?? first ?? '', last: p?.last ?? rest.join(' '), carNumber: p?.carNumber ?? '', notifyReg: p?.notifyReg !== false};
  const editing = G.state.carEdit;
  const carForm = c => `<div class="card carform"><h3>${c?.id ? 'Edit car' : 'Add a car'}</h3>
    <div class="row wrap"><div class="grow"><label class="f">Name</label><input id="cf_name" maxlength="40" value="${esc(c?.name || '')}" placeholder="e.g. Blue Bronco or Turbo’s TRX-4M"></div>
    <div><label class="f">Car number</label><input id="cf_num" maxlength="4" inputmode="numeric" style="width:90px" value="${esc(c?.number ?? (c?.id || cars.length ? '' : pr.carNumber))}" placeholder="${esc(pr.carNumber || '')}"></div></div>
    <label class="f">Make and model</label><input id="cf_model" maxlength="60" value="${esc(c?.model || '')}" placeholder="e.g. Axial SCX24 Bronco">
    <label class="f">Scale <span class="muted">(for the Show and Shine)</span></label><select id="cf_scale"><option value="">Not set</option>${['1/18', '1/24', '1/30'].map(s => `<option ${c?.scale === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
    <label class="f">Build details</label><textarea id="cf_notes" rows="3" maxlength="600" placeholder="Motor, tires, weights, upgrades…">${esc(c?.notes || '')}</textarea>
    <label class="f">Photo</label>${c?.photo ? `<img class="carphoto" src="${esc(c.photo)}" alt="">` : ''}<input type="file" id="cf_photo" accept="image/*">
    <p><button class="btn pri" data-a="carsave" data-id="${c?.id || ''}">Save car</button> <button class="btn" data-a="carcancel">Cancel</button>${c?.id ? ` <button class="btn warn" data-a="cardel" data-id="${c.id}">Remove</button>` : ''}</p></div>`;
  app.innerHTML = `<h1>My garage</h1>
  <div class="card"><h2>Driver</h2><p class="sub">Filled in for you when you register for an event.</p>
    <div class="row wrap"><div><label class="f">First name</label><input id="pf_first" maxlength="40" value="${esc(pr.first)}"></div><div><label class="f">Last name</label><input id="pf_last" maxlength="40" value="${esc(pr.last)}"></div>
    <div><label class="f">Default car number</label><input id="pf_num" maxlength="4" inputmode="numeric" style="width:90px" value="${esc(pr.carNumber)}"></div></div>
    <p class="sub">Each truck below can have its own number. This one is used for a truck without a number, or when no truck is picked.</p>
    <label class="f"><input type="checkbox" id="pf_notify" ${pr.notifyReg ? 'checked' : ''}> Tell me when registration opens for competitions I’ve entered before (email, and a phone alert if alerts are on)</label>
    <p><button class="btn pri" data-a="pfsave">Save</button></p></div>
  <h2>My prizes</h2><div id="myprizes"><p class="muted">Loading…</p></div>
  ${G.isOrg?.() ? payCodesHTML() : ''}
  <h2>Cars</h2>
  ${editing === 'new' ? carForm(null) : ''}
  ${(d => d.length ? `<div class="note">Two trucks have the same number: ${d.map(esc).join(', ')}. Give each truck its own number so judges and the scoreboard can tell them apart.</div>` : '')(dupNumbers(cars, pr.carNumber))}
  <div class="cars">${cars.map(c => editing === c.id ? carForm(c) : `<div class="card car" id="car_${esc(c.id)}">${c.photo ? `<img class="carphoto" src="${esc(c.photo)}" alt="">` : '<div class="carphoto none">\u{1F699}</div>'}
    <div class="grow"><b>${carNum(c, pr.carNumber) ? `<span class="carnum">#${esc(carNum(c, pr.carNumber))}</span> ` : ''}${esc(c.name)}</b><div class="sub">${esc([c.model, c.scale ? c.scale + ' scale' : ''].filter(Boolean).join(' \u00b7 '))}</div>${c.notes ? `<div class="carnotes">${esc(c.notes)}</div>` : ''}<div class="sub" id="carrec_${c.id}"></div></div>
    <button class="btn sm" data-a="caredit" data-id="${c.id}">Edit</button></div>`).join('') || (editing ? '' : '<p class="muted">No cars yet.</p>')}</div>
  ${editing ? '' : '<p><button class="btn" data-a="caradd">+ Add a car</button></p>'}
  <h2>My events</h2><div id="hist"><p class="muted">Loading your results…</p></div>`;
  if (G.isOrg?.()) renderPayCodes(user.uid).catch(() => {});
  { const mp = $('#myprizes'); if (mp) renderMyPrizes(mp, {db: G.db(), uid: user.uid, esc, toast: G.toast, contests: G.contests}).catch(() => { mp.innerHTML = '<p class="muted">Couldn\u2019t load your prizes.</p>'; }); }
  const h = await history(user.uid);
  const el = $('#hist'); if (!el) return;
  el.innerHTML = h.map(({c, rows}) => `<div class="card"><b><a href="#/c/${c.id}/results">${esc(c.name)}</a></b> <span class="sub">${esc(eventStart(c) || '')}</span>
    ${rows.map(r => `<div class="deck row"><div class="grow">${esc(r.class)} <span class="sub">${esc(r.display)}${r.car ? ' · ' + esc(r.car) : ''}</span></div>
      <span>${r.total != null ? `${r.total} pts · ${G.fmtTime(r.timeMs)}${r.place ? ` · <b>${ord(r.place)}</b> of ${r.of}` : ''}` : '<span class="muted">no score</span>'}</span></div>`).join('') || '<p class="muted">Registered, no runs yet.</p>'}</div>`).join('') || '<p class="muted">No events yet.</p>';
  // each car's record
  cars.forEach(c => { const mine = h.flatMap(x => x.rows).filter(r => r.carId === c.id && r.total != null), wins = mine.filter(r => r.place === 1).length, el = $('#carrec_' + c.id);
    if (el) el.textContent = mine.length ? `${mine.length} run${mine.length > 1 ? 's' : ''}${wins ? ` · ${wins} win${wins > 1 ? 's' : ''}` : ''} · best ${Math.min(...mine.map(r => r.total))} pts` : 'No scored runs yet'; });
}

// A truck's number, or the driver's default number when the truck has none.
export const carNum = (c, dflt) => String(c?.number || dflt || '');
function dupNumbers(cars, dflt) {
  const seen = {}; cars.forEach(c => { const n = carNum(c, dflt); if (n) seen[n] = [...(seen[n] || []), c.name]; });
  return Object.entries(seen).filter(([, l]) => l.length > 1).map(([n, l]) => `#${n} (${l.join(', ')})`);
}

// Opening, saving or closing a car keeps you where you were on the page instead of jumping to the top.
// The top bar stays on screen, so the form is placed just below it.
const toForm = () => { const f = document.querySelector('.carform'); if (!f) return; const top = document.querySelector('.top'), h = top && getComputedStyle(top).position === 'sticky' ? top.offsetHeight : 0; window.scrollTo({top: f.getBoundingClientRect().top + scrollY - h - 8}); };
const toCar = id => { const c = id && document.getElementById('car_' + id); if (c) c.scrollIntoView({block: 'center'}); };

export async function profileClick(a, t, app) {
  const user = G.user(); if (!user) return false;
  if (a === 'pfsave') {
    const num = $('#pf_num').value.trim().replace(/[^\w-]/g, '').slice(0, 4);
    G.hello?.($('#pf_first').value);
    await saveProfile(user.uid, {first: $('#pf_first').value.trim().slice(0, 40), last: $('#pf_last').value.trim().slice(0, 40), carNumber: num, notifyReg: !!$('#pf_notify')?.checked});
    G.toast('Saved. It will be filled in next time you register.'); return true;
  }
  if (a === 'caradd') { G.state.carEdit = 'new'; await profilePage(app); toForm(); return true; }
  if (a === 'caredit') { G.state.carEdit = t.dataset.id; await profilePage(app); toForm(); return true; }
  if (a === 'carcancel') { const id = G.state.carEdit; G.state.carEdit = null; await profilePage(app); toCar(id); return true; }
  if (a === 'cardel') { if (!confirm('Remove this car from your garage? Past results keep its name.')) return true; await G.db().del(`profiles/${user.uid}/cars/${t.dataset.id}`); G.state.carEdit = null; profilePage(app); return true; }
  if (a === 'carsave') {
    const name = $('#cf_name').value.trim(); if (!name) { G.toast('Give the car a name.'); return true; }
    const id = t.dataset.id || 'car' + Date.now().toString(36), f = $('#cf_photo').files[0], d = {name: name.slice(0, 40), number: $('#cf_num').value.trim().replace(/[^\w-]/g, '').slice(0, 4), model: $('#cf_model').value.trim().slice(0, 60), notes: $('#cf_notes').value.trim().slice(0, 600), scale: $('#cf_scale').value, ...(t.dataset.id ? {} : {ts: Date.now()})};
    if (f) { try { d.photo = await shrinkPhoto(f); } catch (e) { G.toast(e.message); return true; } }
    await G.db().set(`profiles/${user.uid}/cars/${id}`, d); G.state.carEdit = null; await profilePage(app); toCar(id); return true;
  }
  return false;
}
