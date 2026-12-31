// Raffle / door prizes and discount codes (prizes phase 5). Both shown on Manage → Prizes.
//  Event: raffle {mode: 'off'|'free'|'names'|'numbers', from, to}. Prizes with award {type:'raffle'} are drawn for.
//   free: every driver who checked in gets one entry. names: staff record buyers and how many tickets
//   (contests/{cid}/private/raffle {tickets:[{name, uid, n}], draws:[...]}). numbers: numbered paper tickets, from..to.
//   Must be present to win: "Not here: draw again" skips that ticket and draws again.
//  Discount codes: contests/{cid}/perks/{id} = {title, code, details, expires, sponsor}: readable by drivers once they're
//   checked in, shown on the event page and in My garage, and emailed at check-in (POST /api/perk-email).
import {creditText} from './lib/credit.js';
let G = {};
const $ = s => document.querySelector(s);
const esc = s => G.esc(s);
export function initRaffle(deps) {
  G = deps;
  document.addEventListener('click', e => { const t = e.target.closest('[data-rf]'); if (t) click(t).catch(x => G.toast('Could not save: ' + (x?.message || x))); });
  document.addEventListener('change', e => { const t = e.target.closest('[data-rfc]'); if (t) change(t).catch(x => G.toast('Could not save: ' + (x?.message || x))); });
}
const ST = () => G.ST(), C = () => ST().c || {}, P = () => ST().prizes || [];
const rafflePrizes = () => P().filter(p => p.award?.type === 'raffle').sort((a, b) => (a.order || 0) - (b.order || 0));
const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };

export function staffRaffleWatch() {
  const s = ST(); if (s.rfWatch === s.cid) return; s.rfWatch = s.cid;
  const re = () => { if (s.tab === 'prizes') { s.drawn = null; G.redraw(); } };
  const u1 = G.db().watch(`contests/${s.cid}/private/raffle`, d => { s.raffle = d || {}; re(); });
  const u2 = G.db().watch(`contests/${s.cid}/perks`, l => { s.perks = l || []; re(); });
  G.addUnsub(() => { u1(); u2(); if (ST()) ST().rfWatch = null; });
}

// ---------- raffle ----------
function pool() {
  const r = C().raffle || {}, priv = ST().raffle || {}, won = new Set((priv.draws || []).filter(d => d.won).map(d => d.key)), skipped = new Set((priv.draws || []).filter(d => !d.won).map(d => d.key));
  let tickets = [];
  if (r.mode === 'free') tickets = (ST().entries || []).filter(e => e.present && !e.withdrawn).map(e => ({key: 'u:' + e.id, label: e.name, uid: e.id}));
  if (r.mode === 'names') (priv.tickets || []).forEach((t, i) => { for (let k = 0; k < (Number(t.n) || 0); k++) tickets.push({key: 'n:' + i + ':' + k, person: 'n:' + i, label: t.name, uid: t.uid || ''}); });
  if (r.mode === 'numbers') { const a = Number(r.from) || 0, b = Number(r.to) || 0; for (let n = a; n <= b && tickets.length < 5000; n++) tickets.push({key: 't:' + n, label: 'Ticket ' + n}); }
  // A person who already won can't win again (names mode: all their tickets drop out); skipped tickets are out.
  const wonPeople = new Set((priv.draws || []).filter(d => d.won && d.person).map(d => d.person));
  return tickets.filter(t => !won.has(t.key) && !skipped.has(t.key) && !(t.person && wonPeople.has(t.person)) && !(t.uid && (priv.draws || []).some(d => d.won && d.uid === t.uid)));
}
export function raffleCard() {
  const r = C().raffle || {}, mode = r.mode || 'off', priv = ST().raffle || {}, ps = rafflePrizes(), left = ps.filter(p => !p.winner);
  const modes = [['off', 'No raffle'], ['free', 'Free door prizes (every checked-in driver gets one entry)'], ['names', 'Paid tickets, recorded by name'], ['numbers', 'Paid tickets, numbered paper tickets']];
  return `<details class="card" ${mode !== 'off' ? 'open' : ''}><summary><b>Raffle and door prizes</b> <span class="sub">${mode === 'off' ? 'off' : `${ps.length} prize${ps.length === 1 ? '' : 's'}, ${left.length} left to draw`}</span></summary>
    <select data-rfc="mode">${modes.map(([v, l]) => `<option value="${v}" ${mode === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    ${mode === 'off' ? '' : `<p class="sub">Must be present to win: if the drawn person isn't here, press "Not here" and draw again. Checking local raffle rules for paid tickets is up to you.</p>
    ${mode === 'names' ? `<div class="rftickets">${(priv.tickets || []).map((t, i) => `<div class="row" style="align-items:center"><span class="grow">${esc(t.name)}</span><input type="number" min="0" step="1" class="ppnum" data-rfc="tn" data-i="${i}" value="${Number(t.n) || 0}"> <span class="sub">tickets</span><button class="btn sm" data-rf="trm" data-i="${i}">Remove</button></div>`).join('') || '<p class="muted">No tickets sold yet.</p>'}
      <div class="row wrap"><input id="rf_name" list="rf_people" placeholder="Buyer's name"><datalist id="rf_people">${(ST().entries || []).map(e => `<option value="${esc(e.name)}">`).join('')}</datalist><input id="rf_n" type="number" min="1" step="1" value="1" class="ppnum"><button class="btn sm" data-rf="tadd">+ Add tickets</button></div></div>` : ''}
    ${mode === 'numbers' ? `<div class="row wrap" style="align-items:end"><label class="f2">First ticket number<input type="number" min="0" step="1" data-rfc="from" value="${Number(r.from) || ''}"></label><label class="f2">Last ticket number sold<input type="number" min="0" step="1" data-rfc="to" value="${Number(r.to) || ''}"></label></div>` : ''}
    <p class="sub">${pool().length} ticket${pool().length === 1 ? '' : 's'} in the draw.</p>
    ${ps.map(p => `<div class="pzhand"><span class="grow"><b>${esc(p.title)}</b>${creditText(p) ? ` <span class="sub">from ${esc(creditText(p))}</span>` : ''} ${p.winner ? `→ <b>${esc(p.winner.display)}</b>` : ''}</span>${p.winner ? `<button class="btn sm" data-rf="undo" data-id="${esc(p.id)}">Undo</button>` : `<button class="btn sm pri" data-rf="draw" data-id="${esc(p.id)}">Draw</button>`}<button class="btn sm" data-pz="edit" data-id="${esc(p.id)}">Edit</button></div>`).join('')}
    <button class="btn sm" data-rf="addprize">+ Raffle prize</button>
    ${(priv.draws || []).length ? `<details><summary class="sub">Draw history (${priv.draws.length})</summary>${priv.draws.slice().reverse().map(d => `<div class="sub">${new Date(d.at).toLocaleTimeString()} · ${esc(d.label)} · ${d.won ? 'won ' + esc(d.prize || '') : 'not here'}</div>`).join('')}</details>` : ''}`}</details>`;
}
async function draw(pid) {
  const p = P().find(x => x.id === pid), l = pool(); if (!p) return;
  if (!l.length) return G.toast('No tickets left in the draw.');
  const tk = l[rnd(l.length)];
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'rfm';
  ov.innerHTML = `<div class="modalbox" style="max-width:480px;text-align:center"><p class="sub">${esc(p.title)}</p><h1 class="rfbig"></h1><p>Is this person here?</p>
    <div class="row" style="justify-content:center"><button class="btn pri big" data-rf="here">Here: they win</button><button class="btn big" data-rf="nothere">Not here: draw again</button></div><p><button class="btn sm" data-rf="rfclose">Cancel</button></p></div>`;
  document.body.appendChild(ov); ov.querySelector('.rfbig').textContent = tk.label;
  DR = {p, tk};
}
let DR = null;
async function logDraw(won) {
  const priv = ST().raffle || {}, d = {at: Date.now(), key: DR.tk.key, label: DR.tk.label, person: DR.tk.person || '', uid: DR.tk.uid || '', won, prize: DR.p.title};
  await G.db().set(`contests/${ST().cid}/private/raffle`, {tickets: priv.tickets || [], draws: [...(priv.draws || []), d].slice(-300)}, false);
}

// ---------- discount codes ----------
export function perksCard() {
  const l = ST().perks || [];
  return `<details class="card"><summary><b>Discount codes for every contestant</b> <span class="sub">${l.length ? `${l.length} code${l.length === 1 ? '' : 's'}` : 'none yet'}</span></summary>
    <p class="sub">Each driver sees these on their phone and in My garage once they check in, and gets them by email.</p>
    ${l.map(x => `<div class="pzhand"><span class="grow"><b>${esc(x.title)}</b> <code>${esc(x.code)}</code>${x.sponsor ? ` <span class="sub">from ${esc(x.sponsor)}</span>` : ''}${x.expires ? ` <span class="sub">· until ${esc(x.expires)}</span>` : ''}</span><button class="btn sm" data-rf="perkedit" data-id="${esc(x.id)}">Edit</button></div>`).join('')}
    <button class="btn sm" data-rf="perkadd">+ Discount code</button></details>`;
}
function perkDialog(x) {
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'rfm';
  ov.innerHTML = `<div class="modalbox" style="max-width:480px"><h3 style="margin-top:0">${x.id ? 'Edit discount code' : 'Add a discount code'}</h3>
    <label class="f">What it is</label><input id="pk_title" placeholder="15% off at Hobby Shop X"><label class="f">Code</label><input id="pk_code" autocomplete="off" spellcheck="false">
    <label class="f">Details <span class="muted">(optional)</span></label><textarea id="pk_det" rows="2" placeholder="Online or in store. One use per person."></textarea>
    <div class="row wrap"><label class="f2">Sponsor <span class="muted">(optional)</span><input id="pk_sp"></label><label class="f2">Use by <span class="muted">(optional)</span><input type="date" id="pk_exp"></label></div>
    <div id="pk_err" class="sub"></div><div class="row" style="margin-top:12px"><button class="btn pri" data-rf="perksave">Save</button><button class="btn" data-rf="rfclose">Cancel</button>${x.id ? '<button class="btn warn" data-rf="perkdel" style="margin-left:auto">Delete</button>' : ''}</div></div>`;
  document.body.appendChild(ov);
  $('#pk_title').value = x.title || ''; $('#pk_code').value = x.code || ''; $('#pk_det').value = x.details || ''; $('#pk_sp').value = x.sponsor || ''; $('#pk_exp').value = x.expires || '';
  PK = x;
}
let PK = null;
// The driver's own view, once they've checked in.
export function perksDriverHTML(list) {
  if (!list?.length) return '';
  return `<div class="card"><h3>Your discount codes</h3><p class="sub">Thanks for coming! These are for everyone who entered.</p>${list.map(x => `<div class="mpcode"><b>${esc(x.title)}</b><div><code>${esc(x.code)}</code> <button class="btn sm" data-mp="copy" data-code="${esc(x.code)}">Copy</button></div>${x.details ? `<div class="sub">${esc(x.details)}</div>` : ''}${x.expires ? `<div class="sub">Use by ${esc(x.expires)}</div>` : ''}</div>`).join('')}</div>`;
}

async function click(t) {
  const a = t.dataset.rf, db = G.db(), cid = ST().cid;
  if (a === 'rfclose') { $('#rfm')?.remove(); return; }
  if (a === 'addprize') return G.addPrize({type: 'raffle'});
  if (a === 'tadd') { const name = ($('#rf_name').value || '').trim().slice(0, 60), n = Math.max(1, Math.round(Number($('#rf_n').value) || 1)); if (!name) return G.toast('Type the buyer’s name.');
    const e = (ST().entries || []).find(x => x.name === name), priv = ST().raffle || {}, tickets = [...(priv.tickets || [])], i = tickets.findIndex(x => x.name === name);
    if (i >= 0) tickets[i] = {...tickets[i], n: (Number(tickets[i].n) || 0) + n}; else tickets.push({name, uid: e?.id || '', n});
    await db.set(`contests/${cid}/private/raffle`, {tickets, draws: priv.draws || []}, false); return; }
  if (a === 'trm') { const priv = ST().raffle || {}, tickets = [...(priv.tickets || [])]; tickets.splice(Number(t.dataset.i), 1); await db.set(`contests/${cid}/private/raffle`, {tickets, draws: priv.draws || []}, false); return; }
  if (a === 'draw') return draw(t.dataset.id);
  if (a === 'here') { await logDraw(true); await db.set(`contests/${cid}/prizes/${DR.p.id}`, {winner: {display: DR.tk.label, uid: DR.tk.uid || '', source: 'raffle', ticket: DR.tk.key, at: Date.now()}, handoff: 'pending'}); $('#rfm')?.remove(); G.toast(`${DR.tk.label} wins ${DR.p.title}!`); return; }
  if (a === 'nothere') { await logDraw(false); $('#rfm')?.remove(); return draw(DR.p.id); }
  if (a === 'undo') { await db.set(`contests/${cid}/prizes/${t.dataset.id}`, {winner: null, handoff: 'pending'}); const priv = ST().raffle || {}; const p = P().find(x => x.id === t.dataset.id);
    const draws = [...(priv.draws || [])]; for (let i = draws.length - 1; i >= 0; i--) if (draws[i].won && draws[i].prize === p?.title) { draws[i] = {...draws[i], won: false, undone: true}; break; }
    await db.set(`contests/${cid}/private/raffle`, {tickets: priv.tickets || [], draws}, false); return; }
  if (a === 'perkadd') return perkDialog({});
  if (a === 'perkedit') { const x = (ST().perks || []).find(y => y.id === t.dataset.id); if (x) perkDialog(x); return; }
  if (a === 'perksave') { const title = $('#pk_title').value.trim(), code = $('#pk_code').value.trim(); if (!title || !code) { $('#pk_err').textContent = 'Fill in what it is and the code.'; return; }
    const id = PK.id || 'pk' + Date.now().toString(36);
    await db.set(`contests/${cid}/perks/${id}`, {title: title.slice(0, 100), code: code.slice(0, 80), details: $('#pk_det').value.trim().slice(0, 500), sponsor: $('#pk_sp').value.trim().slice(0, 80), expires: $('#pk_exp').value || '', ts: Date.now()}, false); $('#rfm')?.remove(); return; }
  if (a === 'perkdel') { await db.del(`contests/${cid}/perks/${PK.id}`); $('#rfm')?.remove(); return; }
}
async function change(t) {
  const a = t.dataset.rfc, db = G.db(), cid = ST().cid;
  if (a === 'mode') { await db.set('contests/' + cid, {raffle: {mode: t.value}}); return; }
  if (a === 'from' || a === 'to') { await db.set('contests/' + cid, {raffle: {[a]: Math.max(0, Math.round(Number(t.value) || 0))}}); return; }
  if (a === 'tn') { const priv = ST().raffle || {}, tickets = [...(priv.tickets || [])]; tickets[Number(t.dataset.i)] = {...tickets[Number(t.dataset.i)], n: Math.max(0, Math.round(Number(t.value) || 0))}; await db.set(`contests/${cid}/private/raffle`, {tickets, draws: priv.draws || []}, false); return; }
}
