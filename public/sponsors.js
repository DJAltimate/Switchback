// Sponsors (prizes phase 2).
//  competitions/{id}/sponsors/{sid} = {name, url, logo, notes, ts}: public, so credits and logos can show anywhere.
//  sponsorAccess/{email}__{compId} = {email, compId, sid, sponsorName, compName}: who has Sponsor access. Readable by
//    that person and the competition's staff. A sponsor sees and updates only the "make and deliver" part of their prizes.
// Pages: #/k/{id}/sponsors (staff manage sponsors) and #/sponsor (My sponsor work).
import {shrinkPhoto} from './profile.js';
import {ask} from './lib/ask.js';
import {publicName} from './contacts.js';
import {initSponsorPhotos, sponsorPhotoRow, photoDialog} from './prizephoto.js';
import {prizeThumb} from './lib/prizephoto.js';
import {listOf} from './lib/credit.js';
import {eventStart, eventDays, fmtDays} from './lib/regwindow.js';
let G = {};
const $ = s => document.querySelector(s);
const esc = s => G.esc(s);
const ord = n => ['', '1st', '2nd', '3rd'][n] || n + 'th';
const money = v => Number(v) > 0 ? '$' + (Math.round(Number(v) * 100) / 100).toLocaleString('en-US') : '$0';
export const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : (u && /^[\w-]+(\.[\w-]+)+/.test(u) ? 'https://' + u : '');
export const MAKE = [['todo', 'Not started'], ['progress', 'In progress'], ['made', 'Complete'], ['delivered', 'Delivered']];
// How a finished prize reached the organizer. Details that could be private (tracking, photo, notes) live in
// contests/{cid}/prizeDelivery/{pid}, readable only by the organizers and that prize's sponsor.
export const HOW = [['handoff', 'Handed off to the event organizer'], ['hq', 'Dropped off at event headquarters'], ['shipped', 'Shipped']];
export const howName = h => (HOW.find(x => x[0] === h) || [, ''])[1];
export const COURIERS = [['ups', 'UPS'], ['usps', 'USPS'], ['fedex', 'FedEx'], ['dhl', 'DHL'], ['other', 'Other']];
export function trackUrl(courier, n) {
  const t = encodeURIComponent(String(n || '').replace(/\s+/g, '')); if (!t) return '';
  return {ups: `https://www.ups.com/track?tracknum=${t}`, usps: `https://tools.usps.com/go/TrackConfirmAction?tLabels=${t}`, fedex: `https://www.fedex.com/fedextrack/?trknbr=${t}`, dhl: `https://www.dhl.com/us-en/home/tracking/tracking-express.html?submit=1&tracking-id=${t}`}[courier] || '';
}
export function deliveryHTML(d, how, escf) {
  const e = escf || esc; if (!how && !d) return '';
  const c = (COURIERS.find(x => x[0] === d?.courier) || [, d?.courierName || ''])[1], u = trackUrl(d?.courier, d?.tracking);
  return `<div class="sub spdeliv">${e(howName(how || d?.how))}${how === 'shipped' || d?.how === 'shipped' ? `${c ? ' via ' + e(c) : ''}${d?.tracking ? ` \u00b7 ${u ? `<a href="${e(u)}" target="_blank" rel="noopener">${e(d.tracking)}</a>` : e(d.tracking)}` : ''}` : ''}${d?.who ? ` \u00b7 ${e(d.who)}` : ''}${d?.note ? `<div>Note: ${e(d.note)}</div>` : ''}${d?.photo ? `<img class="pzthumb" src="${e(d.photo)}" alt="Delivery photo">` : ''}</div>`;
}
export const makeName = s => (MAKE.find(x => x[0] === s) || MAKE[0])[1];

export function initSponsors(deps) {
  G = deps;
  initSponsorPhotos({esc: s => G.esc(s), toast: m => G.toast(m), db: () => G.db(), user: () => G.user(), find: findItem, redraw: () => WK?.draw()});
  document.addEventListener('change', e => { const t = e.target.closest('[data-spc]'); if (!t) return;
    if (t.dataset.spc === 'sel') t.checked ? SEL.add(t.dataset.k) : SEL.delete(t.dataset.k);
    if (t.dataset.spc === 'selgrp') t.dataset.keys.split(',').forEach(k => t.checked ? SEL.add(k) : SEL.delete(k));
    if (t.dataset.spc === 'selgrp') document.querySelectorAll('[data-spc=sel]').forEach(x => { x.checked = SEL.has(x.dataset.k); });
    const b = document.getElementById('spbulk'); if (b) { b.hidden = !SEL.size; b.innerHTML = bulkHTML(); } });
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
  WK = {data: {}, sig: {}, loading: new Set()};
  const draw = () => {
    if (!WK) return;
    const links = mySponsorLinks();
    if (!G.user()) { app.innerHTML = '<h1>My sponsor work</h1><div class="card"><p>Sign in with the email the organizer added.</p><a class="btn pri" href="#/signin">Sign in</a></div>'; return; }
    if (!links.length) { app.innerHTML = `<h1>My sponsor work</h1><div class="card"><p>${esc(G.user().email)} doesn't have Sponsor access yet. Ask the organizer to add this email to your sponsor profile.</p></div>`; return; }
    app.innerHTML = '<h1>My sponsor work</h1><p class="sub">The prizes you’re providing. Start each one, mark it complete, then mark it delivered once the organizer has it or it’s shipped. Tick several to change them all at once. You can also add a <b>product/prize photo</b>, the picture everyone sees for that prize.</p>' + links.map(l => linkHTML(l)).join('');
    // Read again when this competition's list of events changes too (the event list can arrive after this page opens).
    links.forEach(l => { const key = l.compId + '|' + l.sid; if (!WK.data[key] || WK.sig[key] !== evSig(l)) load(l); });
  };
  WK.draw = draw;
  unsubs.push(onMine(draw)); unsubs.push(G.onContests(draw)); unsubs.push(() => { WK = null; });
  draw();
}
// Everything is read at once (all events side by side, and each event's extra reads side by side), and the prize
// list is asked for only this sponsor's prizes, so the page waits for about one round trip instead of dozens in a row.
// A read that hangs (Safari can leave the Firestore connection stalled) is cut off after 6 s and tried once more
// straight from the server; only that read is retried, not the whole list. The "connection is slow" note shows only
// if a read that matters (the prizes, their codes and delivery) failed both times.
const evSig = l => (G.contests() || []).filter(e => e.compId === l.compId).map(e => e.id).sort().join(',');
const within = (pr, ms = 6000) => Promise.race([pr, new Promise((_, rej) => setTimeout(() => rej(new Error('stalled')), ms))]);
async function load(l) {
  const key = l.compId + '|' + l.sid; if (!WK || WK.loading.has(key)) return; WK.loading.add(key);
  const db = G.db(); let missed = false;
  // Normal read first; if it hangs or fails, once more from the server. important = counts toward the slow note.
  const read = async (normal, server, important = true) => {
    try { return await within(normal()); } catch (x) {}
    try { return await within(server(), 10000); } catch (x) { if (important) missed = true; throw x; }
  };
  const get = (p, imp) => read(() => db.get(p), () => db.fresh(p), imp);
  const evs = (G.contests() || []).filter(e => e.compId === l.compId); WK.sig[key] = evSig(l);
  const one = async e => {
    let ps = []; try { ps = await read(() => db.listWhere(`contests/${e.id}/prizes`, 'sponsorId', l.sid), () => db.listWhere(`contests/${e.id}/prizes`, 'sponsorId', l.sid, true)); } catch (x) { return null; }
    if (!ps.length) return null;
    // Class entries, from the public per-class counts (registrations themselves are private); the runs list is a fallback.
    const drivers = (async () => {
      let n = 0, live; try { live = await get(`contests/${e.id}/live/classes`, false); n = Object.values(live?.use || {}).reduce((t, x) => t + (Number(x.used) || 0), 0); } catch (x) {}
      if (!n && !live) try { n = new Set((await read(() => db.list(`contests/${e.id}/runs`), () => db.listFresh(`contests/${e.id}/runs`), false)).map(r => r.uid).filter(Boolean)).size; } catch (x) {}
      return n;
    })();
    await Promise.all([
      (async () => { const pics = `contests/${e.id}/prizePhotos`; let l2 = []; try { l2 = await read(() => db.listWhere(pics, 'sid', l.sid), () => db.listWhere(pics, 'sid', l.sid, true)); } catch (x) {}
        ps.forEach(p => { p._pic = l2.find(d => d.id === p.id) || null; }); })(),
      ...ps.filter(p => p.kind === 'egift').map(async p => { try { p._code = await get(`contests/${e.id}/prizeCodes/${p.id}`); } catch (x) { p._code = null; } }),
      ...ps.filter(p => p.make?.needed).map(async p => { try { p._del = await get(`contests/${e.id}/prizeDelivery/${p.id}`); } catch (x) { p._del = null; } })]);
    return {e, ps, drivers: await drivers};
  };
  const [me, ...res] = await Promise.all([get(`competitions/${l.compId}/sponsors/${l.sid}`, false).catch(() => null), ...evs.map(one)]), out = res.filter(Boolean);
  if (me?.logo) out.forEach(r => r.ps.forEach(p => { p._logo = me.logo; }));
  if (!WK) return;
  WK.loading.delete(key);
  if (missed) WK.stalled = (WK.stalled || new Set()).add(key); else WK.stalled?.delete(key);
  WK.data[key] = out; WK.draw();
}
// ---------- the checklist ----------
const STATUS_ORDER = ['progress', 'todo', 'made', 'delivered'];
const SEC = {progress: ['In progress', ''], todo: ['Not started', ''], made: ['Complete, but not delivered', 'Mark these as delivered once they have been handed off to the event organizer, or shipped.'], delivered: ['Delivered', '']};
const st = p => STATUS_ORDER.includes(p.make?.status) ? p.make.status : 'todo';
const groupBy = () => { try { return localStorage.getItem('spgroup') || 'event'; } catch (e) { return 'event'; } };
const SEL = new Set();
const KIND = {trophy: 'Trophy', product: 'Product', giftcard: 'Gift card', egift: 'E-gift card', swag: 'Swag', other: 'Other'};
const where = (e, p) => p.award?.type === 'place' ? `${(e.classes || []).find(k => k.id === p.award.classId)?.name || 'Class'}, ${ord(p.award.place)}` : p.award?.type === 'bis' ? `Best in Show ${p.award.scale}` : p.award?.type === 'raffle' ? 'Raffle' : (p.award?.title || 'Special award');
function itemHTML(r, p, today) {
  const m = p.make || {}, s = st(p), due = m.by ? Math.round((Date.parse(m.by) - Date.parse(today)) / 864e5) : null, id = r.e.id + '|' + p.id;
  const next = {todo: `<button class="btn sm" data-sp="set" data-v="progress" data-k="${esc(id)}">Start</button><button class="btn sm pri" data-sp="set" data-v="made" data-k="${esc(id)}">Mark complete</button>`,
    progress: `<button class="btn sm pri" data-sp="set" data-v="made" data-k="${esc(id)}">Mark complete</button>`,
    made: `<button class="btn sm pri" data-sp="deliver" data-k="${esc(id)}">Mark delivered\u2026</button>`, delivered: ''}[s];
  const back = m.received ? null : {progress: 'todo', made: 'progress', delivered: 'made'}[s];
  return `<div class="spitem st-${s}"><label class="spsel"><input type="checkbox" data-spc="sel" data-k="${esc(id)}" ${SEL.has(id) ? 'checked' : ''} aria-label="Select ${esc(p.title)}"></label>
    ${prizeThumb(p, p._logo, esc)}
    <div class="grow"><b>${esc(p.title)}</b> <span class="pill st-${s}">${esc(makeName(s))}</span>${m.received ? ' <span class="pill st-delivered">Organizer received it \u2713</span>' : ''}
      <div class="sub">${esc(where(r.e, p))}${groupBy() !== 'event' ? ' \u00b7 ' + esc(r.e.name) : ''} \u00b7 ${esc(KIND[p.kind] || 'Prize')}${Number(p.value) ? ' \u00b7 ' + money(p.value) : ''}${m.by && s !== 'delivered' ? ` \u00b7 due ${esc(m.by)}${['todo', 'progress'].includes(s) && due != null ? (due < 0 ? ' <b class="bad">(overdue)</b>' : due <= 7 ? ` (${due} day${due === 1 ? '' : 's'} left)` : '') : ''}` : ''}</div>
      ${p.kind === 'egift' ? `<div class="sub">E-gift code: ${p._code?.code ? '<span class="pill">entered</span>' : '<span class="pill bad">needed</span>'} <button class="btn sm" data-sp="code" data-c="${esc(r.e.id)}" data-id="${esc(p.id)}">${p._code?.code ? 'Change' : 'Enter code'}</button></div>` : ''}
      ${s === 'delivered' ? deliveryHTML(p._del, m.how) : p._del?.note ? `<div class="sub">Note: ${esc(p._del.note)}</div>` : ''}${p.cosponsors?.length ? `<div class="sub">With co-sponsor${p.cosponsors.length === 1 ? '' : 's'} ${esc(listOf(p.cosponsors.map(s => s.name)))}</div>` : ''}${p.about ? `<div class="sub">${esc(p.about)}</div>` : ''}${sponsorPhotoRow(id, p, r.e)}</div>
    <div class="spacts">${next}<button class="btn sm" data-sp="note" data-k="${esc(id)}">Note</button>${back ? `<button class="btn sm" data-sp="set" data-v="${back}" data-k="${esc(id)}" title="Move back to ${esc(makeName(back))}">Undo</button>` : ''}</div></div>`;
}
function checklist(rows, today) {
  const items = rows.flatMap(r => r.ps.filter(p => p.make?.needed).map(p => ({r, p})));
  if (!items.length) return '';
  const g = groupBy(), groups = list => {
    if (g === 'event') return rows.map(r => [`${r.e.name} \u00b7 ${fmtDays(r.e) || ''}`, list.filter(x => x.r === r)]).filter(x => x[1].length);
    const key = x => g === 'type' ? (KIND[x.p.kind] || 'Other') : x.p.award?.type === 'place' ? ((x.r.e.classes || []).find(k => k.id === x.p.award.classId)?.name || 'Class') : 'Special awards';
    const m = new Map(); list.forEach(x => { const k = key(x); m.set(k, [...(m.get(k) || []), x]); });
    return [...m.entries()].sort((a, b) => a[0] === 'Special awards' ? 1 : b[0] === 'Special awards' ? -1 : a[0].localeCompare(b[0], undefined, {numeric: true}));
  };
  const sortIn = list => list.sort((a, b) => (a.p.make?.by || '9999').localeCompare(b.p.make?.by || '9999') || String(a.p.title).localeCompare(String(b.p.title), undefined, {numeric: true}));
  const count = s => items.filter(x => st(x.p) === s).length;
  return `<div class="row wrap spbar"><span class="sub">Group by</span>${[['event', 'Event'], ['type', 'Award type'], ['class', 'Class']].map(([v, l]) => `<button class="btn sm ${g === v ? 'pri' : ''}" data-sp="group" data-v="${v}">${l}</button>`).join('')}
      <span class="grow"></span>${STATUS_ORDER.map(s => `<span class="pill st-${s}">${count(s)} ${esc(makeName(s).toLowerCase())}</span>`).join(' ')}</div>
    <div id="spbulk" class="spbulk" ${SEL.size ? '' : 'hidden'}>${bulkHTML()}</div>
    ${STATUS_ORDER.map(s => { const list = sortIn(items.filter(x => st(x.p) === s)); if (!list.length) return '';
      const body = groups(list).map(([h, xs]) => `<div class="spgrp"><div class="spgh"><label><input type="checkbox" data-spc="selgrp" data-keys="${esc(xs.map(x => x.r.e.id + '|' + x.p.id).join(','))}"> ${esc(h)}</label> <span class="sub">${xs.length}</span></div>${xs.map(x => itemHTML(x.r, x.p, today)).join('')}</div>`).join('');
      const head = `<h3 class="spsec st-${s}">${esc(SEC[s][0])} <span class="sub">${list.length}</span></h3>${SEC[s][1] ? `<p class="sub">${esc(SEC[s][1])}</p>` : ''}`;
      return s === 'delivered' ? `<details class="spsecd"><summary>${head}</summary>${body}</details>` : head + body; }).join('')}`;
}
const bulkHTML = () => `<b>${SEL.size} selected</b> ${['progress', 'made'].map(v => `<button class="btn sm" data-sp="bulk" data-v="${v}">${esc(makeName(v))}</button>`).join('')}<button class="btn sm pri" data-sp="bulkdeliver">Delivered\u2026</button><button class="btn sm" data-sp="bulk" data-v="todo">Not started</button><button class="btn sm" data-sp="bulkphoto">Product/prize photo\u2026</button><button class="btn sm" data-sp="selclear">Clear</button>`;
function linkHTML(l) {
  const key = l.compId + '|' + l.sid, rows = WK.data[key];
  const today = new Date().toISOString().slice(0, 10);
  if (!rows) return `<h2>${esc(l.sponsorName)} · ${esc(l.compName)}</h2>${G.sk(2)}`;
  const slow = WK.stalled?.has(key) ? '<div class="note">The connection is slow, so some prizes may be missing. <a href="#/sponsor" data-sp="reload">Reload</a></div>' : '';
  const up = rows.filter(r => (eventDays(r.e).end || '9999') >= today).sort((a, b) => (eventStart(a.e) || '').localeCompare(eventStart(b.e) || ''));
  const past = rows.filter(r => !up.includes(r)).sort((a, b) => (eventStart(b.e) || '').localeCompare(eventStart(a.e) || ''));
  const all = rows.flatMap(r => r.ps), value = all.reduce((t, p) => t + (Number(p.value) || 0), 0), reach = rows.reduce((t, r) => t + r.drivers, 0);
  const other = up.flatMap(r => r.ps.filter(p => !p.make?.needed).map(p => ({r, p})));
  const pastCard = r => `<div class="card"><h3 style="margin:0">${esc(r.e.name)}</h3><div class="sub">${esc(fmtDays(r.e) || '')}${r.drivers ? ` · ${r.drivers} driver${r.drivers === 1 ? '' : 's'}` : ''}</div>
    ${r.ps.map(p => `<div class="pzchip">${prizeThumb(p, p._logo, esc)}<div class="grow"><b>${esc(p.title)}</b> <span class="sub">${esc(where(r.e, p))}${Number(p.value) ? ' · ' + money(p.value) : ''}</span>${p.winner?.display ? `<div class="sub">Won by ${esc(G.dn(p.winner))}</div>` : ''}</div></div>`).join('')}</div>`;
  return slow + `<h2>${esc(l.sponsorName)} · ${esc(l.compName)}</h2>
    <div class="grid3 spstats"><div><b>${all.length}</b><span>prize${all.length === 1 ? '' : 's'} provided</span></div><div><b>${money(value)}</b><span>total value</span></div><div><b>${reach}</b><span>class entries reached</span></div></div>
    ${up.length ? `<div class="card"><h3 style="margin-top:0">Your checklist</h3>${checklist(up, today) || '<p class="muted">Nothing to make for upcoming events.</p>'}</div>` : '<p class="muted">No upcoming prizes.</p>'}
    ${other.length ? `<details class="card"><summary><b>Other prizes you're providing</b> <span class="sub">${other.length}, nothing to make</span></summary>${other.map(x => `<div class="pzchip">${prizeThumb(x.p, x.p._logo, esc)}<div class="grow"><b>${esc(x.p.title)}</b> <span class="sub">${esc(x.r.e.name)} \u00b7 ${esc(where(x.r.e, x.p))}</span>${x.p.kind === 'egift' ? ` <button class="btn sm" data-sp="code" data-c="${esc(x.r.e.id)}" data-id="${esc(x.p.id)}">${x.p._code?.code ? 'Change code' : 'Enter code'}</button>` : ''}${sponsorPhotoRow(x.r.e.id + '|' + x.p.id, x.p, x.r.e)}</div></div>`).join('')}</details>` : ''}
    ${past.length ? '<h3>Past events</h3>' + past.map(pastCard).join('') : ''}`;
}
// Find a loaded prize by "cid|pid".
function findItem(k) {
  const [cid, pid] = String(k).split('|');
  for (const [key, rows] of Object.entries(WK?.data || {})) for (const r of rows) if (r.e.id === cid) { const p = r.ps.find(x => x.id === pid); if (p) return {cid, pid, p, r, key}; }
  return null;
}
// Change status for one or many prizes: shown at once, then saved, then the organizers get one phone alert.
async function setStatus(keys, status, delivery) {
  const db = G.db(), who = G.user()?.email || '', at = Date.now(), done = [];
  const found = keys.map(findItem).filter(Boolean);
  found.forEach(x => { x.p.make = {...(x.p.make || {}), status, at, who, how: status === 'delivered' ? delivery?.how || '' : null}; if (delivery) x.p._del = {...(x.p._del || {}), ...delivery}; });
  WK.draw();
  for (const x of found) {
    await db.set(`contests/${x.cid}/prizes/${x.pid}`, {make: x.p.make});
    if (delivery) await db.set(`contests/${x.cid}/prizeDelivery/${x.pid}`, {...delivery, at, by: who}, false);
    done.push({cid: x.cid, pid: x.pid});
  }
  if (!G.demo?.() && done.length) G.idToken().then(t => fetch('/api/sponsor-update', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({idToken: t, items: done.slice(0, 40)})})).catch(() => {});
  G.toast(found.length > 1 ? `${found.length} prizes: ${makeName(status)}.` : status === 'delivered' ? 'Marked delivered. Thank you!' : `Marked ${makeName(status).toLowerCase()}.`);
}
let DV = null;
function deliverDialog(keys) {
  DV = {keys, photo: ''};
  const first = findItem(keys[0])?.p._del || {};
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'dvm';
  ov.innerHTML = `<div class="modalbox" style="max-width:500px"><h3 style="margin-top:0">Mark ${keys.length === 1 ? esc(findItem(keys[0])?.p.title || 'prize') : keys.length + ' prizes'} delivered</h3>
    <div class="dvhow">${HOW.map(([v, l]) => `<label class="sswho"><input type="radio" name="dv_how" value="${v}" ${first.how === v ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>
    <div id="dv_ship" hidden><div class="row wrap"><label class="f2">Courier<select id="dv_courier">${COURIERS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label><label class="f2">Tracking number<input id="dv_track" autocomplete="off" spellcheck="false" maxlength="60"></label></div></div>
    <div id="dv_whob" hidden><label class="f" id="dv_wl">Left with, or where</label><input id="dv_who" maxlength="120"></div>
    <label class="f">Note to the organizer <span class="muted">(optional)</span></label><textarea id="dv_note" rows="2" maxlength="500"></textarea>
    <label class="f">Delivery photo <span class="muted">(optional: the drop-off or the shipping label. Private: only you and the organizers see it. It isn’t the product/prize photo)</span></label><div class="row"><img id="dv_img" class="pzthumb big" alt="" hidden><label class="btn sm">Take or choose photo<input type="file" accept="image/*" capture="environment" id="dv_file" hidden></label></div>
    <div id="dv_err" class="sub bad"></div><div class="row" style="margin-top:12px"><button class="btn pri" data-sp="dvsave">Mark delivered</button><button class="btn" data-sp="dvx">Cancel</button></div></div>`;
  document.body.appendChild(ov);
  const sync = () => { const h = ov.querySelector('input[name=dv_how]:checked')?.value; $('#dv_ship').hidden = h !== 'shipped'; $('#dv_whob').hidden = !h || h === 'shipped'; $('#dv_wl').textContent = h === 'hq' ? 'Left with, or where' : 'Handed to'; };
  ov.addEventListener('change', e => { if (e.target.name === 'dv_how') sync(); });
  $('#dv_courier').value = first.courier || 'ups'; $('#dv_track').value = first.tracking || ''; $('#dv_who').value = first.who || ''; $('#dv_note').value = first.note || ''; sync();
  $('#dv_file').addEventListener('change', async ev => { const f = ev.target.files?.[0]; if (!f) return; try { DV.photo = await shrinkPhoto(f); $('#dv_img').src = DV.photo; $('#dv_img').hidden = false; } catch (x) { $('#dv_err').textContent = x.message; } });
}
async function noteDialog(k) {
  const x = findItem(k); if (!x) return;
  const v = await ask({title: 'Note to the organizer', message: x.p.title, value: x.p._del?.note || '', placeholder: 'e.g. Trophies are at the shop, pick up anytime after 3 PM', ok: 'Save note'});
  if (v === null) return;
  x.p._del = {...(x.p._del || {}), note: String(v).trim().slice(0, 500)}; WK.draw();
  await G.db().set(`contests/${x.cid}/prizeDelivery/${x.pid}`, {note: x.p._del.note, at: Date.now(), by: G.user()?.email || ''});
  G.toast('Note saved for the organizer.');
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
  if (a === 'reload') { location.reload(); return; }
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
    await db.set(`contests/${cid}/prizeCodes/${pid}`, {code: code.slice(0, 200), terms: $('#cd_terms').value.trim().slice(0, 1000), expires: $('#cd_noexp').checked ? '' : $('#cd_exp').value || '', noExpiry: $('#cd_noexp').checked, by: publicName(), at: Date.now()}, false);
    $('#cdm')?.remove(); G.toast('Code saved. The winner gets it in their prize email.');
    const p = await db.get(`contests/${cid}/prizes/${pid}`); const l = mySponsorLinks().find(x => x.sid === p?.sponsorId); if (l && WK) { WK.loading.delete(l.compId + '|' + l.sid); load(l); }
    return;
  }
  if (a === 'codex') { $('#cdm')?.remove(); return; }
  if (a === 'group') { try { localStorage.setItem('spgroup', t.dataset.v); } catch (e) {} WK?.draw(); return; }
  if (a === 'set') { if (t.dataset.v === 'delivered') return deliverDialog([t.dataset.k]); return setStatus([t.dataset.k], t.dataset.v); }
  if (a === 'deliver') return deliverDialog([t.dataset.k]);
  if (a === 'note') return noteDialog(t.dataset.k);
  if (a === 'bulk') { const ks = [...SEL]; SEL.clear(); return setStatus(ks, t.dataset.v); }
  if (a === 'bulkphoto') return photoDialog([...SEL]);
  if (a === 'bulkdeliver') return deliverDialog([...SEL]);
  if (a === 'selclear') { SEL.clear(); WK?.draw(); return; }
  if (a === 'dvx') { $('#dvm')?.remove(); return; }
  if (a === 'dvsave') {
    const how = document.querySelector('input[name=dv_how]:checked')?.value; if (!how) { $('#dv_err').textContent = 'Choose how it was delivered.'; return; }
    const d = {how, note: $('#dv_note').value.trim().slice(0, 500), photo: DV.photo || findItem(DV.keys[0])?.p._del?.photo || ''};
    if (how === 'shipped') { d.courier = $('#dv_courier').value; d.tracking = $('#dv_track').value.trim().slice(0, 60); if (!d.tracking) { $('#dv_err').textContent = 'Enter the tracking number so the organizer can follow the package.'; return; } d.who = ''; }
    else { d.who = $('#dv_who').value.trim().slice(0, 120); d.courier = ''; d.tracking = ''; if (how === 'hq' && !d.who) { $('#dv_err').textContent = 'Say who has it or where it was left.'; return; } }
    const ks = DV.keys; $('#dvm')?.remove(); ks.forEach(k => SEL.delete(k)); return setStatus(ks, 'delivered', d);
  }
  if (a === 'made' || a === 'delivered' || a === 'undo') {
    const cid = t.dataset.c, path = `contests/${cid}/prizes/${t.dataset.id}`, p = await db.get(path); if (!p) return;
    const status = a === 'undo' ? 'made' : a;
    const make = {...(p.make || {}), status, at: Date.now(), who: publicName(), whoUid: G.user()?.uid || ''};
    // Show the change at once; the full reload after it reads every event and takes a moment.
    const l = mySponsorLinks().find(x => x.sid === p.sponsorId), key = l && l.compId + '|' + l.sid;
    const row = key && WK?.data[key]?.flatMap(r => r.ps).find(x => x.id === t.dataset.id); if (row) { row.make = make; WK.draw(); }
    await db.set(path, {make});
    G.toast(status === 'delivered' ? 'Marked delivered. Thank you!' : 'Marked made.');
    if (l) { WK.loading.delete(key); load(l); }
  }
}
