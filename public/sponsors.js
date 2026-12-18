// Sponsors (prizes phase 2).
//  competitions/{id}/sponsors/{sid} = {name, url, logo, notes, ts}: public, so credits and logos can show anywhere.
//  sponsorAccess/{email}__{compId} = {email, compId, sid, sponsorName, compName}: who has Sponsor access. Readable by
//    that person and the competition's staff. A sponsor sees and updates only the "make and deliver" part of their prizes.
// Pages: #/k/{id}/sponsors (staff manage sponsors) and #/sponsor (My sponsor work).
import {shrinkPhoto} from './profile.js';
import {ask} from './lib/ask.js';
import {eventStart, eventDays, fmtDays} from './lib/regwindow.js';
let G = {};
const $ = s => document.querySelector(s);
const esc = s => G.esc(s);
const ord = n => ['', '1st', '2nd', '3rd'][n] || n + 'th';
const money = v => Number(v) > 0 ? '$' + (Math.round(Number(v) * 100) / 100).toLocaleString('en-US') : '$0';
export const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : (u && /^[\w-]+(\.[\w-]+)+/.test(u) ? 'https://' + u : '');
export const MAKE = [['todo', 'To do'], ['made', 'Made'], ['delivered', 'Delivered to organizer']];
export const makeName = s => (MAKE.find(x => x[0] === s) || MAKE[0])[1];

export function initSponsors(deps) {
  G = deps;
  document.addEventListener('click', e => { const t = e.target.closest('[data-sp]'); if (t) click(t).catch(x => G.toast('Could not save: ' + (x?.message || x))); });
}

// ---------- sponsor lists (cached per competition) ----------
const CACHE = new Map(), cacheL = new Set();
export function watchSponsors(compId) {
  if (!compId) return () => {};
  return G.db().watch(`competitions/${compId}/sponsors`, l => { CACHE.set(compId, (l || []).sort((a, b) => String(a.name).localeCompare(String(b.name)))); cacheL.forEach(f => { try { f(compId); } catch (e) {} }); });
}
export const onSponsors = f => { cacheL.add(f); return () => cacheL.delete(f); };
export const sponsorsOf = compId => CACHE.get(compId) || [];
export const sponsorById = (compId, sid) => sponsorsOf(compId).find(s => s.id === sid) || null;
// Small logo strip for public pages ("Thanks to our sponsors").
export function sponsorStrip(compId, title = 'Thanks to our sponsors') {
  const l = sponsorsOf(compId); if (!l.length) return '';
  return `<div class="card spstrip"><h3>${esc(title)}</h3><div class="splogos">${l.map(s => { const u = safeUrl(s.url), inner = s.logo ? `<img src="${esc(s.logo)}" alt="${esc(s.name)}">` : `<span>${esc(s.name)}</span>`;
    return u ? `<a href="${esc(u)}" target="_blank" rel="noopener" title="${esc(s.name)}">${inner}</a>` : `<div title="${esc(s.name)}">${inner}</div>`; }).join('')}</div></div>`;
}

// ---------- my sponsor access ----------
let MINE = [], mineUnsub = null; const mineL = new Set();
export function watchMine(user) {
  mineUnsub?.(); mineUnsub = null; MINE = [];
  if (user?.email) mineUnsub = G.db().watchWhere('sponsorAccess', 'email', String(user.email).toLowerCase(), l => { MINE = l || []; mineL.forEach(f => { try { f(); } catch (e) {} }); });
  mineL.forEach(f => { try { f(); } catch (e) {} });
}
export const onMine = f => { mineL.add(f); return () => mineL.delete(f); };
export const mySponsorLinks = () => MINE;

// ---------- #/k/{id}/sponsors ----------
let PG = null;
export function sponsorsPage(app, unsubs, compId) {
  PG = {compId, access: []};
  const draw = () => {
    if (!PG || PG.compId !== compId) return;
    const c = G.comp(compId), staff = G.isStaffComp(compId);
    if (!c) { app.innerHTML = G.sk(3); return; }
    const list = sponsorsOf(compId);
    app.innerHTML = `<p><a href="#/k/${esc(compId)}">← ${esc(c.name)}</a></p><h1>Sponsors</h1>
      <p class="sub">Sponsors are credited on prizes, the event pages and results. People you add under <b>Sponsor access</b> get a My sponsor work page: they see the prizes they owe across this competition's events and check them off as made and delivered. They don't see registrations, scores or drivers' details.</p>
      ${staff ? '' : '<div class="note">Only this competition’s moderators can change its sponsors.</div>'}
      ${list.map(s => { const acc = PG.access.filter(a => a.sid === s.id).map(a => a.email); return `<div class="card sprow">${s.logo ? `<img class="splogo" src="${esc(s.logo)}" alt="">` : '<span class="splogo pznoimg"></span>'}
        <div class="grow"><h3 style="margin:0">${esc(s.name)}</h3>${safeUrl(s.url) ? `<div class="sub"><a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${esc(s.url)}</a></div>` : ''}
        ${staff ? `<div class="sub">Sponsor access: ${acc.length ? acc.map(esc).join(', ') : 'nobody yet'}</div>` : ''}${s.notes && staff ? `<div class="sub">${esc(s.notes)}</div>` : ''}</div>
        ${staff ? `<button class="btn sm" data-sp="edit" data-id="${esc(s.id)}">Edit</button>` : ''}</div>`; }).join('') || '<div class="card"><p class="muted">No sponsors yet.</p></div>'}
      ${staff ? '<button class="btn pri" data-sp="add">+ Add sponsor</button>' : ''}`;
  };
  PG.draw = draw;
  unsubs.push(watchSponsors(compId)); unsubs.push(onSponsors(id => { if (id === compId) draw(); })); unsubs.push(G.onComps(draw));
  if (G.isStaffComp(compId)) unsubs.push(G.db().watchWhere('sponsorAccess', 'compId', compId, l => { if (PG) { PG.access = l || []; draw(); } }));
  unsubs.push(() => { PG = null; });
  draw();
}
let ED = null;
function editor(s) {
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'spm';
  ov.innerHTML = `<div class="modalbox"><h2 style="margin-top:0">${s.id ? 'Edit sponsor' : 'Add a sponsor'}</h2>
    <label class="f">Name</label><input type="text" id="sp_name" placeholder="Hobby Shop X">
    <label class="f">Website <span class="muted">(optional)</span></label><input type="url" id="sp_url" placeholder="https://">
    <label class="f">Logo <span class="muted">(optional)</span></label><div class="row" style="align-items:center"><img id="sp_img" class="splogo" alt="" ${s.logo ? '' : 'hidden'}><label class="btn sm">Choose logo<input type="file" accept="image/*" id="sp_file" hidden></label><button class="btn sm" data-sp="nologo" ${s.logo ? '' : 'hidden'}>Remove</button></div>
    <label class="f">Sponsor access <span class="muted">(sign-in emails, one per line)</span></label><textarea id="sp_emails" rows="3" placeholder="maker@example.com"></textarea>
    <p class="sub">They'll see a Sponsor button after signing in with that email, leading to the prizes they owe.</p>
    <label class="f">Notes for staff <span class="muted">(optional)</span></label><textarea id="sp_notes" rows="2"></textarea>
    <div id="sp_msg"></div>
    <div class="row" style="margin-top:14px"><button class="btn pri" data-sp="save">Save sponsor</button><button class="btn" data-sp="cancel">Cancel</button>${s.id ? '<button class="btn warn" data-sp="del" style="margin-left:auto">Delete</button>' : ''}</div></div>`;
  document.body.appendChild(ov);
  $('#sp_name').value = s.name || ''; $('#sp_url').value = s.url || ''; $('#sp_notes').value = s.notes || '';
  $('#sp_emails').value = PG.access.filter(a => a.sid === s.id).map(a => a.email).join('\n');
  if (s.logo) $('#sp_img').src = s.logo;
  ED = {s, logo: s.logo || ''};
  $('#sp_file').addEventListener('change', async e => { const f = e.target.files?.[0]; if (!f) return;
    try { ED.logo = await shrinkPhoto(f, 320, f.type === 'image/png' ? 'image/png' : 'image/jpeg'); $('#sp_img').src = ED.logo; $('#sp_img').hidden = false; ov.querySelector('[data-sp=nologo]').hidden = false; }
    catch (x) { $('#sp_msg').innerHTML = `<div class="note">${esc(x.message)}</div>`; } });
  setTimeout(() => $('#sp_name')?.focus(), 40);
}
async function saveSponsor() {
  const s = ED.s, db = G.db(), compId = PG.compId, name = $('#sp_name').value.trim();
  if (!name) { $('#sp_msg').innerHTML = '<div class="note">Give the sponsor a name.</div>'; return; }
  const emails = [...new Set($('#sp_emails').value.split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(Boolean))];
  const bad = emails.find(x => !/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(x)); if (bad) { $('#sp_msg').innerHTML = `<div class="note">"${esc(bad)}" doesn't look like an email address.</div>`; return; }
  const sid = s.id || 'sp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  await db.set(`competitions/${compId}/sponsors/${sid}`, {name: name.slice(0, 80), url: safeUrl($('#sp_url').value.trim()), logo: ED.logo || '', notes: $('#sp_notes').value.trim().slice(0, 500), ts: Date.now()}, false);
  const old = PG.access.filter(a => a.sid === sid);
  for (const a of old) if (!emails.includes(a.email)) await db.del(`sponsorAccess/${a.email}__${compId}`);
  const taken = PG.access.filter(a => a.sid !== sid && emails.includes(a.email));
  for (const e of emails) if (!taken.some(a => a.email === e)) await db.set(`sponsorAccess/${e}__${compId}`, {email: e, compId, sid, sponsorName: name.slice(0, 80), compName: G.comp(compId)?.name || '', ts: Date.now()}, false);
  $('#spm')?.remove();
  G.toast(taken.length ? `Saved. ${taken.map(a => a.email).join(', ')} already has access for another sponsor here, so wasn't moved.` : 'Sponsor saved.');
}

// ---------- #/sponsor: My sponsor work ----------
let WK = null;
export function sponsorWork(app, unsubs) {
  WK = {data: {}, loading: new Set()};
  const draw = () => {
    if (!WK) return;
    const links = mySponsorLinks();
    if (!G.user()) { app.innerHTML = '<h1>My sponsor work</h1><div class="card"><p>Sign in with the email the organizer added.</p><a class="btn pri" href="#/signin">Sign in</a></div>'; return; }
    if (!links.length) { app.innerHTML = `<h1>My sponsor work</h1><div class="card"><p>${esc(G.user().email)} doesn't have Sponsor access yet. Ask the organizer to add this email to your sponsor profile.</p></div>`; return; }
    app.innerHTML = '<h1>My sponsor work</h1><p class="sub">The prizes you’re providing, by event. Mark each one made, then delivered once the organizer has it.</p>' + links.map(l => linkHTML(l)).join('');
    links.forEach(l => load(l));
  };
  WK.draw = draw;
  unsubs.push(onMine(draw)); unsubs.push(G.onContests(draw)); unsubs.push(() => { WK = null; });
  draw();
}
async function load(l) {
  const key = l.compId + '|' + l.sid; if (WK.loading.has(key)) return; WK.loading.add(key);
  const evs = (G.contests() || []).filter(e => e.compId === l.compId);
  const out = [];
  for (const e of evs) {
    let ps = []; try { ps = (await G.db().list(`contests/${e.id}/prizes`)).filter(p => p.sponsorId === l.sid); } catch (x) {}
    if (!ps.length) continue;
    for (const p of ps.filter(p => p.kind === 'egift')) { try { p._code = await G.db().get(`contests/${e.id}/prizeCodes/${p.id}`); } catch (x) { p._code = null; } }
    // Class entries, from the public per-class counts (registrations themselves are private); runs as a fallback.
    let drivers = 0; try { const u = (await G.db().get(`contests/${e.id}/live/classes`))?.use || {}; drivers = Object.values(u).reduce((t, x) => t + (Number(x.used) || 0), 0); } catch (x) {}
    if (!drivers) try { drivers = new Set((await G.db().list(`contests/${e.id}/runs`)).map(r => r.uid).filter(Boolean)).size; } catch (x) {}
    out.push({e, ps, drivers});
  }
  if (!WK) return; WK.data[key] = out; WK.draw();
}
function linkHTML(l) {
  const key = l.compId + '|' + l.sid, rows = WK.data[key];
  const today = new Date().toISOString().slice(0, 10);
  if (!rows) return `<h2>${esc(l.sponsorName)} · ${esc(l.compName)}</h2>${G.sk(2)}`;
  const up = rows.filter(r => (eventDays(r.e).end || '9999') >= today).sort((a, b) => (eventStart(a.e) || '').localeCompare(eventStart(b.e) || ''));
  const past = rows.filter(r => !up.includes(r)).sort((a, b) => (eventStart(b.e) || '').localeCompare(eventStart(a.e) || ''));
  const all = rows.flatMap(r => r.ps), value = all.reduce((t, p) => t + (Number(p.value) || 0), 0), reach = rows.reduce((t, r) => t + r.drivers, 0);
  const label = (e, p) => p.award?.type === 'place' ? `${esc((e.classes || []).find(k => k.id === p.award.classId)?.name || 'Class')}, ${ord(p.award.place)}` : esc(p.award?.title || 'Special award');
  const card = (r, live) => `<div class="card"><h3 style="margin:0">${esc(r.e.name)}</h3><div class="sub">${esc(fmtDays(r.e) || '')}${r.drivers ? ` · ${r.drivers} driver${r.drivers === 1 ? '' : 's'}` : ''}</div>
    ${r.ps.map(p => { const m = p.make || {}, due = m.by ? Math.round((Date.parse(m.by) - Date.parse(today)) / 864e5) : null;
      return `<div class="pzchip">${p.photo ? `<img class="pzthumb" src="${esc(p.photo)}" alt="">` : '<span class="pzthumb pznoimg"></span>'}<div class="grow"><b>${esc(p.title)}</b> <span class="sub">${label(r.e, p)}${Number(p.value) ? ' · ' + money(p.value) : ''}</span>
      ${m.needed ? `<div class="sub">${m.by ? `Made by ${esc(m.by)}${live && due != null && (m.status || 'todo') === 'todo' ? (due < 0 ? ' <b>(overdue)</b>' : due <= 7 ? ` (${due} day${due === 1 ? '' : 's'} left)` : '') : ''} · ` : ''}<span class="pill ${(m.status || 'todo') === 'todo' ? 'w' : ''}">${esc(makeName(m.status))}</span></div>` : '<div class="sub">Nothing to make: credited as your prize.</div>'}
      ${p.kind === 'egift' ? `<div class="sub">E-gift code: ${p._code?.code ? `<span class="pill">entered</span>${p._code.noExpiry ? ' \u00b7 no expiry' : p._code.expires ? ' \u00b7 use by ' + esc(p._code.expires) : ''}` : '<span class="pill bad">needed</span>'} <button class="btn sm" data-sp="code" data-c="${esc(r.e.id)}" data-id="${esc(p.id)}">${p._code?.code ? 'Edit code' : 'Enter code'}</button></div>` : ''}
      ${!live && p.winner?.display ? `<div class="sub">Won by ${esc(G.dn(p.winner))}</div>` : ''}${p.about ? `<div class="sub">${esc(p.about)}</div>` : ''}</div>
      ${live && m.needed ? `<div class="row" style="flex-direction:column;gap:6px">${(m.status || 'todo') === 'todo' ? `<button class="btn sm pri" data-sp="made" data-c="${esc(r.e.id)}" data-id="${esc(p.id)}">Mark made</button>` : ''}${m.status !== 'delivered' ? `<button class="btn sm" data-sp="delivered" data-c="${esc(r.e.id)}" data-id="${esc(p.id)}">Mark delivered</button>` : `<button class="btn sm" data-sp="undo" data-c="${esc(r.e.id)}" data-id="${esc(p.id)}">Undo</button>`}</div>` : ''}</div>`; }).join('')}</div>`;
  return `<h2>${esc(l.sponsorName)} · ${esc(l.compName)}</h2>
    <div class="grid3 spstats"><div><b>${all.length}</b><span>prize${all.length === 1 ? '' : 's'} provided</span></div><div><b>${money(value)}</b><span>total value</span></div><div><b>${reach}</b><span>class entries reached</span></div></div>
    ${up.length ? '<h3>Coming up</h3>' + up.map(r => card(r, true)).join('') : '<p class="muted">No upcoming prizes.</p>'}
    ${past.length ? '<h3>Past events</h3>' + past.map(r => card(r, false)).join('') : ''}`;
}

let CD = null;
async function codeDialog(cid, pid) {
  let k = null; try { k = await G.db().get(`contests/${cid}/prizeCodes/${pid}`); } catch (x) {}
  CD = {cid, pid};
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'cdm';
  ov.innerHTML = `<div class="modalbox" style="max-width:480px"><h3 style="margin-top:0">E-gift card code</h3><p class="sub">Only the winner, the organizers and you can see it. It goes in the winner's prize email.</p>
    <label class="f">Code</label><input type="text" id="cd_code" autocomplete="off" spellcheck="false">
    <label class="f">Terms the winner needs to know <span class="muted">(optional)</span></label><textarea id="cd_terms" rows="3" placeholder="Valid online only. One use."></textarea>
    <div class="row wrap" style="align-items:end"><label class="f2">Use by<input type="date" id="cd_exp"></label><label class="f" style="font-weight:400"><input type="checkbox" id="cd_noexp"> No expiry date</label></div>
    <div id="cd_err" class="sub"></div><div class="row" style="margin-top:12px"><button class="btn pri" data-sp="codesave">Save code</button><button class="btn" data-sp="codex">Cancel</button></div></div>`;
  document.body.appendChild(ov);
  $('#cd_code').value = k?.code || ''; $('#cd_terms').value = k?.terms || ''; $('#cd_exp').value = k?.expires || ''; $('#cd_noexp').checked = !!k?.noExpiry; $('#cd_exp').disabled = !!k?.noExpiry;
  $('#cd_noexp').addEventListener('change', e => { $('#cd_exp').disabled = e.target.checked; });
  setTimeout(() => $('#cd_code')?.focus(), 40);
}
async function click(t) {
  const a = t.dataset.sp, db = G.db();
  if (a === 'add') return editor({});
  if (a === 'edit') { const s = sponsorById(PG.compId, t.dataset.id); if (s) editor(s); return; }
  if (a === 'cancel') { $('#spm')?.remove(); return; }
  if (a === 'nologo') { ED.logo = ''; $('#sp_img').hidden = true; t.hidden = true; return; }
  if (a === 'save') return saveSponsor();
  if (a === 'del') {
    if (await ask({title: `Delete ${ED.s.name}?`, message: 'Their logo and access are removed. Prizes already credited to them keep the name.', input: false, ok: 'Delete', danger: true}) === null) return;
    for (const x of PG.access.filter(x => x.sid === ED.s.id)) await db.del(`sponsorAccess/${x.email}__${PG.compId}`);
    await db.del(`competitions/${PG.compId}/sponsors/${ED.s.id}`); $('#spm')?.remove(); G.toast('Sponsor deleted.'); return;
  }
  if (a === 'code') return codeDialog(t.dataset.c, t.dataset.id);
  if (a === 'codesave') {
    const {cid, pid} = CD, code = $('#cd_code').value.trim(); if (!code) { $('#cd_err').textContent = 'Enter the code.'; return; }
    await db.set(`contests/${cid}/prizeCodes/${pid}`, {code: code.slice(0, 200), terms: $('#cd_terms').value.trim().slice(0, 1000), expires: $('#cd_noexp').checked ? '' : $('#cd_exp').value || '', noExpiry: $('#cd_noexp').checked, by: G.user()?.email || '', at: Date.now()}, false);
    $('#cdm')?.remove(); G.toast('Code saved. The winner gets it in their prize email.');
    const p = await db.get(`contests/${cid}/prizes/${pid}`); const l = mySponsorLinks().find(x => x.sid === p?.sponsorId); if (l && WK) { WK.loading.delete(l.compId + '|' + l.sid); load(l); }
    return;
  }
  if (a === 'codex') { $('#cdm')?.remove(); return; }
  if (a === 'made' || a === 'delivered' || a === 'undo') {
    const cid = t.dataset.c, path = `contests/${cid}/prizes/${t.dataset.id}`, p = await db.get(path); if (!p) return;
    const status = a === 'undo' ? 'made' : a;
    const make = {...(p.make || {}), status, at: Date.now(), who: G.user()?.email || ''};
    // Show the change at once; the full reload after it reads every event and takes a moment.
    const l = mySponsorLinks().find(x => x.sid === p.sponsorId), key = l && l.compId + '|' + l.sid;
    const row = key && WK?.data[key]?.flatMap(r => r.ps).find(x => x.id === t.dataset.id); if (row) { row.make = make; WK.draw(); }
    await db.set(path, {make});
    G.toast(status === 'delivered' ? 'Marked delivered. Thank you!' : 'Marked made.');
    if (l) { WK.loading.delete(key); load(l); }
  }
}
