// Prizes phase 4: prize-plan templates, inventory, costs and reports. Shown on Manage → Prizes.
//  prizeplans/{id} = {name, compId, shareAll, count, ts}; prizeplans/{id}/items/{n} = a prize without winner or status,
//    its class saved by name (matched to the new event's classes) and its made-by date as days before the event.
//  competitions/{id}.defaultPrizePlan: the template every new event in the competition starts from.
//  competitions/{id}/inventory/{item} = {name, kind, qty, cost, notes}: stock on hand (staff only).
//    A prize linked to an item takes one from stock when it's picked up or shipped, and puts it back if that's undone.
//  contests/{cid}/prizeCosts/{prize} = {cost}: what a prize cost the organizer (staff only).
import {syncCommon} from './commonprizes.js';
import {dropSponsorPhoto} from './lib/prizephoto.js';
import {ask} from './lib/ask.js';
import {eventDays} from './lib/regwindow.js';
import {KINDS, kindName} from './lib/prizes.js';
let G = {}, H = {};
const $ = s => document.querySelector(s);
const esc = s => G.esc(s);
const money = v => '$' + (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('en-US', {minimumFractionDigits: 0, maximumFractionDigits: 2});
const dayShift = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const daysBefore = (by, start) => Math.round((Date.parse(start + 'T12:00:00Z') - Date.parse(by + 'T12:00:00Z')) / 864e5);
export const TAKEN = ['picked', 'shipped'];

export function initPlus(g, h) {
  G = g; H = h;
  document.addEventListener('click', e => { const t = e.target.closest('[data-pp]'); if (t) click(t).catch(x => G.toast('Could not save: ' + (x?.message || x))); });
  document.addEventListener('change', e => { const t = e.target.closest('[data-ppc]'); if (t) change(t).catch(x => G.toast('Could not save: ' + (x?.message || x))); });
}
const comp = () => H.C().compId || '';
// Staff-only data, loaded while the Prizes tab is open.
export function plusWatches() {
  const s = H.ST(); if (s.ppWatch === s.cid) return; s.ppWatch = s.cid;
  const re = () => { if (s.tab === 'prizes') { s.drawn = null; G.redraw(); } }, uns = [];
  uns.push(G.db().watch(`contests/${s.cid}/prizeCosts`, l => { s.costs = Object.fromEntries((l || []).map(x => [x.id, Number(x.cost) || 0])); re(); }));
  if (comp()) uns.push(G.db().watch(`competitions/${comp()}/inventory`, l => { s.inv = (l || []).sort((a, b) => String(a.name).localeCompare(String(b.name))); re(); }));
  uns.push(G.db().watch('prizeplans', l => { s.plans = (l || []).filter(p => p.compId === comp() || p.shareAll || G.user()?.admin).sort((a, b) => String(a.name).localeCompare(String(b.name))); re(); }));
  G.addUnsub(() => { uns.forEach(u => u()); if (H.ST()) H.ST().ppWatch = null; });
}

// ---------- templates ----------
export function templatesCard() {
  const plans = H.ST().plans || [], def = G.comp(comp())?.defaultPrizePlan || '';
  return `<details class="card"><summary><b>Prize plan templates</b> <span class="sub">save this plan, or start from a saved one</span></summary>
    <p class="sub">A template keeps every prize here (photos, sponsors, values, made-by timing) without winners or status. Class prizes are matched to classes with the same name.</p>
    <div class="row wrap"><select id="pp_sel"><option value="">Choose a template…</option>${plans.map(p => `<option value="${esc(p.id)}">${esc(p.name)}${p.compId !== comp() ? ' (shared)' : ''}${p.id === def ? ' ★ default' : ''}</option>`).join('')}</select><button class="btn sm" data-pp="apply">Use it here</button><button class="btn sm" data-pp="savetpl">Save this plan as a template…</button></div>
    ${plans.filter(p => p.compId === comp()).map(p => `<div class="setrow"><div class="grow"><b>${esc(p.name)}</b> <span class="sub">${p.count || 0} prize${p.count === 1 ? '' : 's'}${p.id === def ? ' · default for new events' : ''}</span>
      <label class="sub" style="display:block"><input type="checkbox" data-ppc="share" data-id="${esc(p.id)}" ${p.shareAll ? 'checked' : ''}> Share with all competitions</label></div>
      <div class="row wrap">${comp() ? `<button class="btn sm" data-pp="default" data-id="${esc(p.id)}">${p.id === def ? 'Stop using as default' : 'Make default'}</button>` : ''}<button class="btn sm warn" data-pp="deltpl" data-id="${esc(p.id)}">Delete</button></div></div>`).join('')}</details>`;
}
async function saveTemplate() {
  const prizes = H.P().filter(p => !(p.common && p.linked !== false)), commons = H.ST().commons || [];
  if (!prizes.length && !commons.length) return G.toast('Add some prizes first.');
  const name = ((await ask({title: 'Save as a template', message: 'Name for this prize plan:', placeholder: 'Standard prizes', ok: 'Save'})) || '').trim().slice(0, 60); if (!name) return;
  const db = G.db(), start = eventDays(H.C()).start, same = (H.ST().plans || []).find(p => p.compId === comp() && p.name.toLowerCase() === name.toLowerCase());
  if (same && await ask({title: 'Replace template?', message: `Replace "${same.name}" with this event's prizes?`, input: false, ok: 'Replace'}) === null) return;
  const id = same?.id || 'pl' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  if (same) for (let i = 0; i < (same.count || 0); i++) await db.del(`prizeplans/${id}/items/i${i}`).catch(() => {});
  await db.set('prizeplans/' + id, {name, compId: comp(), shareAll: !!same?.shareAll, count: prizes.length + commons.length, by: G.user()?.uid || '', ts: Date.now()}, false);
  let i = 0;
  for (const p of prizes) {
    const {id: _i, winner: _w, handoff: _h, handoffAt: _ha, tracking: _t, stockTaken: _s, common: _c, linked: _l, ...item} = dropSponsorPhoto(p);
    if (item.award?.type === 'place') item.award = {type: 'place', className: (H.C().classes || []).find(k => k.id === p.award.classId)?.name || '', place: p.award.place};
    if (item.make?.needed) item.make = {needed: true, status: 'todo', daysBefore: item.make.by && start ? daysBefore(item.make.by, start) : 1};
    item.cost = H.ST().costs?.[p.id] || 0;
    await db.set(`prizeplans/${id}/items/i${i++}`, item, false);
  }
  // Common prizes travel with their ticks by class name, so they fit an event whose classes have new ids.
  const cname = id => (H.C().classes || []).find(k => k.id === id)?.name || '';
  for (const g of commons) {
    const {id: _g, ticks, seen: _s, ...item} = g;
    item.award = {type: 'common'}; item.ticksByName = Object.fromEntries(Object.entries(ticks || {}).map(([k, v]) => [cname(k), v]).filter(([k]) => k));   // unticked classes kept (as []), so they stay unticked
    if (item.make?.needed) item.make = {needed: true, daysBefore: item.make.by && start ? daysBefore(item.make.by, start) : 1};
    await db.set(`prizeplans/${id}/items/i${i++}`, item, false);
  }
  G.toast(`Saved the template "${name}".`);
}
// Adds a template's prizes to an event. Used here and when a new event starts from the competition's default.
export async function applyPlan(db, planId, cid, event) {
  const plan = await db.get('prizeplans/' + planId); if (!plan) return {added: 0, unmatched: []};
  const items = (await db.list(`prizeplans/${planId}/items`)) || [], start = eventDays(event).start, unmatched = new Set();
  let added = 0;
  for (const it of items) {
    const {id: _i, cost, ...p} = it;
    if (p.award?.type === 'common') {
      const {award: _a, ticksByName = {}, ...g} = p, cls = event.classes || [], key = s => String(s || '').trim().toLowerCase();
      g.ticks = Object.fromEntries(cls.map(k => [k.id, (Object.entries(ticksByName).find(([n]) => key(n) === key(k.name))?.[1] || (g.newClasses ? [1, 2, 3] : []))]));
      g.seen = cls.map(k => k.id); g.cost = Number(cost) || Number(g.cost) || 0;
      if (g.make?.needed) g.make = {needed: true, by: start ? dayShift(start, -(Number(g.make.daysBefore) || 1)) : ''};
      const gid = 'cg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      await db.set(`contests/${cid}/commonPrizes/${gid}`, {...g, order: Date.now() + added, ts: Date.now()}, false);
      added += await syncCommon(db, cid, {...g, id: gid, order: Date.now() + added}, cls, [], {}, null) ? 1 : 0;
      continue;
    }
    if (p.award?.type === 'place') {
      const k = (event.classes || []).find(x => String(x.name).trim().toLowerCase() === String(p.award.className || '').trim().toLowerCase());
      if (!k) { unmatched.add(p.award.className); continue; }
      p.award = {type: 'place', classId: k.id, place: p.award.place};
    }
    if (p.make?.needed) p.make = {needed: true, status: 'todo', by: start ? dayShift(start, -(Number(p.make.daysBefore) || 1)) : ''};
    const pid = 'pz' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await db.set(`contests/${cid}/prizes/${pid}`, {...p, order: Date.now() + added, ts: Date.now()}, false);
    if (Number(cost)) await db.set(`contests/${cid}/prizeCosts/${pid}`, {cost: Number(cost)}, false);
    added++;
  }
  return {added, unmatched: [...unmatched].filter(Boolean)};
}

// ---------- inventory ----------
export function inventoryCard() {
  if (!comp()) return '';
  const inv = H.ST().inv || [], planned = id => H.P().filter(p => p.inventoryId === id && !p.stockTaken).length;
  const short = inv.filter(x => planned(x.id) > (Number(x.qty) || 0));
  return `<details class="card" ${short.length ? 'open' : ''}><summary><b>Inventory</b> <span class="sub">${inv.length ? `${inv.length} item${inv.length === 1 ? '' : 's'}${short.length ? ` · <b>short on ${short.length}</b>` : ''}` : 'track trophies and stock on hand'}</span></summary>
    <p class="sub">Stock is shared by every event in this competition. A prize linked to an item takes one from stock when it's picked up or shipped.</p>
    ${inv.length ? `<table class="pptable"><tr><th>Item</th><th>On hand</th><th>Planned here</th><th>Cost each</th><th></th></tr>${inv.map(x => { const n = planned(x.id), q = Number(x.qty) || 0;
      return `<tr><td><b>${esc(x.name)}</b> <span class="sub">${esc(kindName(x.kind))}</span></td><td><input type="number" min="0" step="1" value="${q}" data-ppc="qty" data-id="${esc(x.id)}" class="ppnum"></td><td>${n}${n > q ? ` <span class="pill bad">short ${n - q}</span>` : ''}</td><td>${Number(x.cost) ? money(x.cost) : ''}</td><td><button class="btn sm" data-pp="invedit" data-id="${esc(x.id)}">Edit</button></td></tr>`; }).join('')}</table>` : ''}
    <button class="btn sm" data-pp="invadd">+ Add item</button></details>`;
}
async function invDialog(x) {
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'ppm';
  ov.innerHTML = `<div class="modalbox" style="max-width:460px"><h3 style="margin-top:0">${x.id ? 'Edit item' : 'Add an inventory item'}</h3>
    <label class="f">Name</label><input id="iv_name" placeholder="1st place trophy"><label class="f">Kind</label><select id="iv_kind">${KINDS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
    <div class="row wrap"><label class="f2">On hand<input type="number" id="iv_qty" min="0" step="1"></label><label class="f2">Cost each ($)<input type="number" id="iv_cost" min="0" step="0.01"></label></div>
    <label class="f">Notes <span class="muted">(optional)</span></label><input id="iv_notes" placeholder="Reorder from …">
    <div id="iv_err" class="sub"></div><div class="row" style="margin-top:12px"><button class="btn pri" data-pp="invsave">Save</button><button class="btn" data-pp="close">Cancel</button>${x.id ? '<button class="btn warn" data-pp="invdel" style="margin-left:auto">Delete</button>' : ''}</div></div>`;
  document.body.appendChild(ov);
  $('#iv_name').value = x.name || ''; $('#iv_kind').value = x.kind || 'trophy'; $('#iv_qty').value = x.qty ?? 0; $('#iv_cost').value = x.cost || ''; $('#iv_notes').value = x.notes || '';
  ED = x; setTimeout(() => $('#iv_name')?.focus(), 40);
}
let ED = null;
// Stock follows hand-off: picked up or shipped takes one; going back to not handed out returns it.
export async function stockOnHandoff(p, next) {
  if (!p?.inventoryId || !comp() || H.ST().c?.practice) return {};
  const item = (H.ST().inv || []).find(x => x.id === p.inventoryId); if (!item) return {};
  const take = TAKEN.includes(next) && !p.stockTaken, give = !TAKEN.includes(next) && p.stockTaken;
  if (!take && !give) return {};
  await G.db().set(`competitions/${comp()}/inventory/${item.id}`, {qty: Math.max(0, (Number(item.qty) || 0) + (take ? -1 : 1))});
  return {stockTaken: take};
}

// ---------- numbers ----------
export function numbersCard() {
  const ps = H.P(); if (!ps.length) return '';
  const costs = H.ST().costs || {}, val = ps.reduce((t, p) => t + (Number(p.value) || 0), 0), cost = ps.reduce((t, p) => t + (costs[p.id] || 0), 0);
  const spon = ps.filter(p => p.sponsorId || p.sponsor), sVal = spon.reduce((t, p) => t + (Number(p.value) || 0), 0);
  const by = new Map(); spon.forEach(p => { const k = p.sponsor || 'Sponsor'; const o = by.get(k) || {n: 0, v: 0}; o.n++; o.v += Number(p.value) || 0; by.set(k, o); });
  const co = new Map(); ps.forEach(p => (p.cosponsors || []).forEach(s => co.set(s.name, (co.get(s.name) || 0) + 1)));
  const won = ps.filter(p => p.winner?.uid || p.winner?.display), open = won.filter(p => !['picked', 'shipped'].includes(p.handoff) && p.kind !== 'egift');
  return `<details class="card"><summary><b>Numbers</b> <span class="sub">${ps.length} prize${ps.length === 1 ? '' : 's'} · ${money(val)} retail value</span></summary>
    <div class="grid3 spstats"><div><b>${money(val)}</b><span>retail value</span></div><div><b>${money(cost)}</b><span>cost to you</span></div><div><b>${money(sVal)}</b><span>from sponsors</span></div></div>
    ${by.size ? `<table class="pptable"><tr><th>Sponsor</th><th>Prizes</th><th>Value</th></tr>${[...by].sort((a, b) => b[1].v - a[1].v).map(([k, o]) => `<tr><td>${esc(k)}</td><td>${o.n}</td><td>${money(o.v)}</td></tr>`).join('')}</table>` : ''}
    ${co.size ? `<p class="sub">Co-sponsors: ${[...co].map(([k, n]) => `${esc(k)} on ${n} prize${n === 1 ? '' : 's'}`).join(', ')}. The value counts toward the sponsor.</p>` : ''}
    <p class="sub">${won.length ? `${won.length} prize${won.length === 1 ? '' : 's'} awarded${open.length ? `, <b>${open.length} not handed out or shipped yet</b>` : ', all handed out'}.` : 'No winners yet.'}</p>
    ${comp() ? '<button class="btn sm" data-pp="season">Season totals for this competition</button><div id="pp_season"></div>' : ''}</details>`;
}
async function seasonReport() {
  const el = $('#pp_season'); if (!el) return; el.innerHTML = '<p class="muted">Adding up…</p>';
  const db = G.db(), evs = (G.contests() || []).filter(e => e.compId === comp()), rows = [];
  for (const e of evs) {
    let ps = [], cs = []; try { ps = await db.list(`contests/${e.id}/prizes`); } catch (x) {} try { cs = await db.list(`contests/${e.id}/prizeCosts`); } catch (x) {}
    if (!ps.length) continue; const cm = Object.fromEntries(cs.map(c => [c.id, Number(c.cost) || 0]));
    rows.push({e, n: ps.length, v: ps.reduce((t, p) => t + (Number(p.value) || 0), 0), c: ps.reduce((t, p) => t + (cm[p.id] || 0), 0), s: ps.filter(p => p.sponsorId || p.sponsor).reduce((t, p) => t + (Number(p.value) || 0), 0), owed: ps.filter(p => (p.winner?.uid || p.winner?.display) && !['picked', 'shipped'].includes(p.handoff) && p.kind !== 'egift').length});
  }
  rows.sort((a, b) => String(eventDays(a.e).start).localeCompare(String(eventDays(b.e).start)));
  const T = k => rows.reduce((t, r) => t + r[k], 0);
  el.innerHTML = rows.length ? `<table class="pptable"><tr><th>Event</th><th>Prizes</th><th>Value</th><th>Cost</th><th>Sponsors</th><th>Owed</th></tr>${rows.map(r => `<tr><td>${esc(r.e.name)}</td><td>${r.n}</td><td>${money(r.v)}</td><td>${money(r.c)}</td><td>${money(r.s)}</td><td>${r.owed || ''}</td></tr>`).join('')}
    <tr class="pptotal"><td>Total</td><td>${T('n')}</td><td>${money(T('v'))}</td><td>${money(T('c'))}</td><td>${money(T('s'))}</td><td>${T('owed') || ''}</td></tr></table>` : '<p class="muted">No prizes in this competition yet.</p>';
}

async function click(t) {
  const a = t.dataset.pp, db = G.db();
  if (a === 'close') { $('#ppm')?.remove(); return; }
  if (a === 'savetpl') return saveTemplate();
  if (a === 'apply') {
    const id = $('#pp_sel').value; if (!id) return G.toast('Choose a template first.');
    if (H.P().length && await ask({title: 'Add these prizes?', message: 'The template’s prizes are added to the prizes already here.', input: false, ok: 'Add prizes'}) === null) return;
    const r = await applyPlan(db, id, H.ST().cid, H.C());
    G.toast(`Added ${r.added} prize${r.added === 1 ? '' : 's'}.${r.unmatched.length ? ` No class here named ${r.unmatched.join(', ')}, so those were skipped.` : ''}`); return;
  }
  if (a === 'default') { const cur = G.comp(comp())?.defaultPrizePlan; await db.set('competitions/' + comp(), {defaultPrizePlan: cur === t.dataset.id ? '' : t.dataset.id}); G.toast(cur === t.dataset.id ? 'New events won’t start with a template.' : 'New events in this competition will start with this template.'); return; }
  if (a === 'deltpl') {
    const p = (H.ST().plans || []).find(x => x.id === t.dataset.id); if (!p) return;
    if (await ask({title: `Delete "${p.name}"?`, message: 'Events that already used it keep their prizes.', input: false, ok: 'Delete', danger: true}) === null) return;
    for (let i = 0; i < (p.count || 0); i++) await db.del(`prizeplans/${p.id}/items/i${i}`).catch(() => {});
    await db.del('prizeplans/' + p.id); if (G.comp(comp())?.defaultPrizePlan === p.id) await db.set('competitions/' + comp(), {defaultPrizePlan: ''}); return;
  }
  if (a === 'invadd') return invDialog({});
  if (a === 'invedit') { const x = (H.ST().inv || []).find(y => y.id === t.dataset.id); if (x) invDialog(x); return; }
  if (a === 'invsave') {
    const name = $('#iv_name').value.trim(); if (!name) { $('#iv_err').textContent = 'Give the item a name.'; return; }
    const id = ED.id || 'iv' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    await db.set(`competitions/${comp()}/inventory/${id}`, {name: name.slice(0, 80), kind: $('#iv_kind').value, qty: Math.max(0, Math.round(Number($('#iv_qty').value) || 0)), cost: Math.max(0, Number($('#iv_cost').value) || 0), notes: $('#iv_notes').value.trim().slice(0, 200), ts: Date.now()}, false);
    $('#ppm')?.remove(); return;
  }
  if (a === 'invdel') { if (await ask({title: `Delete ${ED.name}?`, message: 'Prizes linked to it stay, unlinked.', input: false, ok: 'Delete', danger: true}) === null) return; await db.del(`competitions/${comp()}/inventory/${ED.id}`); $('#ppm')?.remove(); return; }
  if (a === 'season') return seasonReport();
}
async function change(t) {
  const a = t.dataset.ppc, db = G.db();
  if (a === 'share') { await db.set('prizeplans/' + t.dataset.id, {shareAll: t.checked}); return; }
  if (a === 'qty') { await db.set(`competitions/${comp()}/inventory/${t.dataset.id}`, {qty: Math.max(0, Math.round(Number(t.value) || 0))}); return; }
}
