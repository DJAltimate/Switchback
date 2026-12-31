// My garage → My prizes (prizes phase 3): everything this driver has won, its status, e-gift codes with terms and
// expiry, and a shipping address form for prizes being shipped.
//  contests/{cid}/shipping/{uid}: the address for that event's prizes (the driver and the event's staff can read it).
//  profiles/{uid}/private/address: the driver's saved address, used to fill the form next time (only they can read it).
import {creditText} from './lib/credit.js';
import {varyLine} from './lib/prizephoto.js';
const ord = n => ['', '1st', '2nd', '3rd'][n] || n + 'th';
const STATUS = {pending: 'Ready to pick up at the prize table', picked: 'Picked up', owed: 'Waiting for you: the organizer has it', ship: 'Being shipped to you', shipped: 'Shipped'};
let X = null;

export async function renderMyPrizes(el, ctx) {
  X = {...ctx, el, won: []};
  const {db, uid, esc} = ctx;
  const savedRead = db.get(`profiles/${uid}/private/address`).catch(() => null);
  const out = (await Promise.all((ctx.contests() || []).map(async c => {
    const perksRead = db.list(`contests/${c.id}/perks`).catch(() => []);
    // Only their own: reading every prize brings every picture along, and holds up whatever is asked for next.
    let ps = []; try { ps = await db.listWhere(`contests/${c.id}/prizes`, 'winner.uid', uid); } catch (e) {}
    // Discount codes: readable only once this driver checked in at that event.
    const perks = await perksRead;
    if (!ps.length && !perks.length) return null;
    for (const p of ps.filter(p => p.kind === 'egift')) { try { p._code = await db.get(`contests/${c.id}/prizeCodes/${p.id}`); } catch (e) { p._code = null; } }
    let ship = null; if (ps.some(p => ['ship', 'owed', 'shipped'].includes(p.handoff))) { try { ship = await db.get(`contests/${c.id}/shipping/${uid}`); } catch (e) {} }
    return {c, ps, ship, perks};
  }))).filter(Boolean);
  X.won = out;
  const saved = await savedRead;
  X.saved = saved;
  if (!el.isConnected) return;
  if (!out.length) { el.innerHTML = '<p class="muted">No prizes or discount codes yet. Good luck at the next event!</p>'; return; }
  const label = (c, p) => p.award?.type === 'place' ? `${ord(p.award.place)}, ${esc((c.classes || []).find(k => k.id === p.award.classId)?.name || '')}` : p.award?.type === 'bis' ? `Best in Show ${esc(p.award.scale)}` : p.award?.type === 'raffle' ? 'Raffle' : esc(p.award?.title || 'Special award');
  el.innerHTML = out.map(({c, ps, ship, perks}) => {
    const needsAddr = ps.some(p => ['ship', 'owed'].includes(p.handoff)) && !ps.every(p => p.handoff === 'shipped');
    return `<div class="card"><b><a href="#/c/${esc(c.id)}/results">${esc(c.name)}</a></b>
    ${ps.map(p => `<div class="pzchip">${p.photo ? `<img class="pzthumb" src="${esc(p.photo)}" alt="">` : '<span class="pzthumb pznoimg"></span>'}<div class="grow">
      <b>${esc(p.title)}</b> <span class="sub">${label(c, p)}${creditText(p) ? ' · from ' + esc(creditText(p)) : ''}</span>
      <div class="sub">${p.kind === 'egift' ? (p._code?.code ? 'Your code is below' : 'Your code is on its way') : esc(STATUS[p.handoff || 'pending'] || '')}${p.handoff === 'shipped' && p.tracking ? ' · tracking ' + esc(p.tracking) : ''}</div>
      ${p._code?.code ? `<div class="mpcode"><code>${esc(p._code.code)}</code><button class="btn sm" data-mp="copy" data-code="${esc(p._code.code)}">Copy</button><div class="sub">${p._code.noExpiry ? 'Doesn’t expire' : p._code.expires ? 'Use by ' + esc(p._code.expires) : ''}</div>${p._code.terms ? `<div class="sub" style="white-space:pre-line">${esc(p._code.terms)}</div>` : ''}</div>` : ''}${varyLine(p)}
    </div></div>`).join('')}
    ${needsAddr ? `<div class="mpship"><b>Shipping address</b>${ship ? `<div class="sub">${esc([ship.name, ship.line1, ship.line2, [ship.city, ship.state, ship.zip].filter(Boolean).join(' ')].filter(Boolean).join(', '))}</div><button class="btn sm" data-mp="addr" data-c="${esc(c.id)}">Change address</button>` : `<div class="sub">Add where to send your prize.</div><button class="btn sm pri" data-mp="addr" data-c="${esc(c.id)}">Add shipping address</button>`}</div>` : ''}
    ${perks?.length ? `<div class="mpship"><b>Discount codes</b>${perks.map(x => `<div class="mpcode"><span>${esc(x.title)}</span> <code>${esc(x.code)}</code> <button class="btn sm" data-mp="copy" data-code="${esc(x.code)}">Copy</button>${x.expires ? `<div class="sub">Use by ${esc(x.expires)}</div>` : ''}${x.details ? `<div class="sub">${esc(x.details)}</div>` : ''}</div>`).join('')}</div>` : ''}</div>`;
  }).join('');
}

function addrDialog(cid) {
  const {esc} = X, cur = X.won.find(w => w.c.id === cid)?.ship || X.saved || {};
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'mpm';
  ov.innerHTML = `<div class="modalbox" style="max-width:480px"><h3 style="margin-top:0">Shipping address</h3><p class="sub">Only you and this event's organizers can see it.</p>
    <label class="f">Name</label><input type="text" id="ad_name" autocomplete="name"><label class="f">Street address</label><input type="text" id="ad_l1" autocomplete="address-line1">
    <label class="f">Apartment, suite <span class="muted">(optional)</span></label><input type="text" id="ad_l2" autocomplete="address-line2">
    <div class="row wrap"><label class="f2">City<input type="text" id="ad_city" autocomplete="address-level2"></label><label class="f2">State<input type="text" id="ad_state" autocomplete="address-level1" maxlength="20"></label><label class="f2">ZIP<input type="text" id="ad_zip" autocomplete="postal-code" maxlength="10" inputmode="numeric"></label></div>
    <label class="f" style="font-weight:400"><input type="checkbox" id="ad_save" checked> Save this address in My garage for next time</label>
    <div id="ad_err" class="sub"></div><div class="row" style="margin-top:12px"><button class="btn pri" data-mp="addrsave" data-c="${esc(cid)}">Save address</button><button class="btn" data-mp="addrx">Cancel</button></div></div>`;
  document.body.appendChild(ov);
  [['name', 'ad_name'], ['line1', 'ad_l1'], ['line2', 'ad_l2'], ['city', 'ad_city'], ['state', 'ad_state'], ['zip', 'ad_zip']].forEach(([k, id]) => { document.getElementById(id).value = cur[k] || ''; });
  setTimeout(() => document.getElementById('ad_name')?.focus(), 40);
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-mp]'); if (!t) return;
  const a = t.dataset.mp;
  if (a === 'copy') { let ok = true; try { await navigator.clipboard.writeText(t.dataset.code); } catch (x) { ok = false; } t.textContent = ok ? 'Copied' : 'Select and copy'; setTimeout(() => { t.textContent = 'Copy'; }, 2000); return; }
  if (!X) return;
  if (a === 'addr') return addrDialog(t.dataset.c);
  if (a === 'addrx') { document.getElementById('mpm')?.remove(); return; }
  if (a === 'addrsave') {
    const g = id => document.getElementById(id).value.trim().slice(0, 120);
    const d = {name: g('ad_name'), line1: g('ad_l1'), line2: g('ad_l2'), city: g('ad_city'), state: g('ad_state'), zip: g('ad_zip'), at: Date.now()};
    if (!d.name || !d.line1 || !d.city || !d.state || !d.zip) { document.getElementById('ad_err').textContent = 'Fill in name, street, city, state and ZIP.'; return; }
    try {
      await X.db.set(`contests/${t.dataset.c}/shipping/${X.uid}`, d, false);
      if (document.getElementById('ad_save').checked) await X.db.set(`profiles/${X.uid}/private/address`, d, false);
    } catch (x) { document.getElementById('ad_err').textContent = 'Could not save. Check the connection.'; return; }
    document.getElementById('mpm')?.remove(); X.toast('Address saved. The organizer can see it now.'); renderMyPrizes(X.el, X);
  }
});
