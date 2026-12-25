// Product/prize photos from sponsors.
//  My sponsor work (#/sponsor): a sponsor picks the picture everyone will see for their prize, checks the preview, and
//    sends it to the organizers. The photo already showing stays up until the new one is approved.
//  Manage > Prizes: organizers (and moderators with the photo job) approve or decline; organizers can remove one later.
// Data and shared rules: lib/prizephoto.js. Not the delivery photo (prizeDelivery), which stays private.
import {shrinkPhoto} from './profile.js';
import {ask} from './lib/ask.js';
import {awarded, groupPhotos, photoCutoff, photosClosed, REASONS, VARY} from './lib/prizephoto.js';
import {fmtWhen, tzOf} from './lib/regwindow.js';
const $ = s => document.querySelector(s);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function log(H, cid, byName, what) {
  H.db().add(`contests/${cid}/activity`, {by: H.user()?.uid || '', byName: String(byName || '').slice(0, 60), act: 'prizephoto', what: what.slice(0, 300), at: Date.now()}).catch(() => {});
}
const names = ps => ps.length > 3 ? `${ps.slice(0, 2).map(p => p.title).join(', ')} and ${ps.length - 2} more` : ps.map(p => p.title).join(', ');

// ---------- the sponsor's side ----------
let S = {}, PH = null;
// hooks: {esc, toast, db, user, find: 'cid|pid' => {cid, pid, p, r}, redraw}
export function initSponsorPhotos(hooks) {
  S = hooks;
  document.addEventListener('click', e => { const t = e.target.closest('[data-pic]'); if (t) sponsorClick(t).catch(x => S.toast('Could not save the photo: ' + (x?.message || x))); });
}
// Under each prize on My sponsor work: what's happening with its photo, and the button. p._pic = the photo not yet approved.
const cutoffText = c => fmtWhen(photoCutoff(c), tzOf(c));
export function sponsorPhotoRow(k, p, event) {
  const esc = S.esc, w = p._pic, img = w ? `<img class="pzthumb" src="${esc(w.photo)}" alt="">` : '';
  if (awarded(p)) return `<div class="sub">${p.photo ? 'Product/prize photo locked' : 'No product/prize photo'}: this prize has been awarded, so only an organizer can change its photo.</div>`;
  const shut = photosClosed(event), act = (a, label) => `<button class="btn sm" data-pic="${a}" data-k="${esc(k)}">${label}</button>`;
  const btn = (shut ? '' : act('open', `${w || p.photo ? 'Change' : 'Add'} product/prize photo`)) + (p.photo && p.photoBy === 'sponsor' ? act('remove', w ? 'Remove current photo' : 'Remove photo') : '');
  const until = photoCutoff(event) ? `<div class="sub picuntil">${shut ? `Photos closed ${esc(cutoffText(event))}. Ask an organizer to add or change one.` : `You can add or change photos until ${esc(cutoffText(event))}.`}</div>` : '';
  if (w?.state === 'waiting') return `<div class="picrow">${img}<div class="grow"><b>Product/prize photo waiting for approval</b><div class="sub">${p.photo ? 'The current photo stays up until an organizer approves this one.' : 'It shows to everyone once an organizer approves it.'}</div></div>${btn}${act('takeback', 'Take back')}${until}</div>`;
  if (w?.state === 'declined') return `<div class="picrow">${img}<div class="grow"><b class="bad">Product/prize photo not approved</b><div class="sub">Reason: ${esc(w.reason || 'none given')}.${shut ? '' : ' You can send another picture.'}${p.photo ? ' The current photo stays up.' : ''}</div></div>${btn}${until}</div>`;
  return `<div class="picrow">${btn}${until}</div>`;
}
// The other class places of the same common prize at the same event.
const siblings = x => x.p.common ? x.r.ps.filter(q => q.common === x.p.common && q.id !== x.pid && q.linked !== false && !awarded(q)) : [];

export function photoDialog(keys) {
  const all = keys.map(S.find).filter(Boolean), xs = all.filter(x => !awarded(x.p) && !photosClosed(x.r.e)), esc = S.esc;
  if (!xs.length) { if (all.length) S.toast('Only an organizer can change these photos now: the prizes are awarded, or the event is about to start.'); return; }
  const one = xs.length === 1 ? xs[0] : null, sib = one ? siblings(one) : [], cur = one?.p.photo || '';
  PH = {xs, sib, photo: ''};
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'picm';
  ov.innerHTML = `<div class="modalbox" role="dialog" aria-modal="true" aria-labelledby="pic_h" style="max-width:500px"><h3 id="pic_h" style="margin-top:0">Product/prize photo</h3>
    <p class="sub">For ${one ? `<b>${esc(one.p.title)}</b>` : `<b>${xs.length} prizes</b>`}${all.length > xs.length ? `. ${plural(all.length - xs.length, 'prize')} left out: already awarded, or the event is about to start.` : ''}</p>
    <p class="note"><b>This is the picture everyone will see for this prize.</b> An organizer checks it first. Kids compete here, so no alcohol, tobacco, weapons or adult content. Shipping labels and drop-off pictures don’t go here: add those when you mark the prize delivered.</p>
    ${xs.some(x => x.p.kind === 'egift' || x.p.kind === 'giftcard') ? '<p class="note"><b>Gift card:</b> keep the code and any card or PIN number out of the picture. This photo is public.</p>' : ''}
    <figure class="picbox"><img id="pic_img" alt="Product/prize photo" ${cur ? `src="${esc(cur)}"` : 'hidden'}><div id="pic_none" class="muted" ${cur ? 'hidden' : ''}>No photo yet</div><figcaption id="pic_cap">${cur ? 'Product/prize photo showing now' : 'Product/prize photo'}</figcaption><div id="pic_vl" class="sub" hidden>${VARY}</div></figure>
    <label class="btn">Take or choose photo<input type="file" accept="image/*" id="pic_file"></label>
    <div id="pic_more" hidden>
      <label class="picck"><input type="checkbox" id="pic_ok"><span>It shows this prize, I have the right to use this picture, and there are no people in it, especially kids.<span class="sub"> Logos on the product are fine. Flyers, prices and QR codes aren’t.</span></span></label>
      <label class="picck"><input type="checkbox" id="pic_vary"><span>${VARY}<span class="sub"> Tick this if the color or version could differ, or only part of what’s shown is included. It shows with the photo.</span></span></label>
      ${sib.length ? `<label class="picck"><input type="checkbox" id="pic_all" ${sib.some(q => q.photo !== one.p.photo) ? '' : 'checked'}><span>Use it for the ${plural(sib.length, 'other class place')} that ${sib.length === 1 ? 'gets' : 'get'} this prize too</span></label>` : ''}
    </div>
    <div id="pic_msg" class="sub bad" role="alert"></div>
    <div class="row wrap" style="margin-top:12px"><button class="btn pri" data-pic="send" disabled>Send for approval</button><button class="btn" data-pic="close">Cancel</button></div></div>`;
  document.body.appendChild(ov);
  const ready = () => { ov.querySelector('[data-pic=send]').disabled = !(PH?.photo && $('#pic_ok').checked); };
  $('#pic_ok').addEventListener('change', ready);
  $('#pic_vary').addEventListener('change', e => { $('#pic_vl').hidden = !e.target.checked; });
  $('#pic_file').addEventListener('change', async e => {
    const f = e.target.files?.[0], mine = PH; if (!f) return; $('#pic_msg').textContent = '';
    try { const d = await shrinkPhoto(f); if (PH !== mine) return;   // closed while the photo was being read
      mine.photo = d; $('#pic_img').src = d; $('#pic_img').hidden = false; $('#pic_none').hidden = true; $('#pic_more').hidden = false;
      $('#pic_cap').textContent = 'New product/prize photo'; $('#pic_ok').checked = false; ready(); }
    catch (x) { if (PH === mine) $('#pic_msg').textContent = x.message; }
  });
}
const close = () => { PH = null; $('#picm')?.remove(); };

// Shown at once, then sent one prize at a time. Any that can't be saved go back to how they were.
async function send(list, photo, vary) {
  const at = Date.now(), uid = S.user()?.uid || '', sent = [];
  const todo = list.map(x => ({...x, was: x.p._pic || null, doc: {state: 'waiting', photo, vary, ok: true, sid: x.p.sponsorId, by: uid, at}}));
  todo.forEach(x => { x.p._pic = x.doc; }); S.redraw();
  const done = () => {
    for (const cid of new Set(sent.map(x => x.cid))) { const ps = sent.filter(x => x.cid === cid).map(x => x.p); log(S, cid, ps[0].sponsor || 'Sponsor', `sent a product/prize photo for approval: ${names(ps)}`); } };
  while (todo.length) {
    const x = todo[0];
    try { await S.db().set(`contests/${x.cid}/prizePhotos/${x.pid}`, x.doc, false); }
    catch (e) { todo.forEach(y => { y.p._pic = y.was; }); S.redraw(); done(); throw e; }
    sent.push(todo.shift());
  }
  done();
  S.toast(list.length > 1 ? `Photo sent for ${list.length} prizes. It shows once an organizer approves it.` : 'Photo sent. It shows once an organizer approves it.');
}
async function sponsorClick(t) {
  const a = t.dataset.pic;
  if (a === 'open') return photoDialog([t.dataset.k]);
  if (a === 'close') return close();
  if (a === 'takeback' || a === 'remove') {
    const x = S.find(t.dataset.k); if (!x) return; const up = a === 'remove';
    if (await ask({title: up ? 'Remove your photo?' : 'Take back this photo?', message: up ? `Everyone stops seeing it on ${x.p.title} right away. No approval needed.` : `The organizers won’t see it, and nothing changes for ${x.p.title}.`, input: false, ok: up ? 'Remove' : 'Take back', danger: up}) === null) return;
    if (up) { const off = {photo: '', photoBy: '', photoVary: false}; await S.db().set(`contests/${x.cid}/prizes/${x.pid}`, off); Object.assign(x.p, off); }
    else { await S.db().del(`contests/${x.cid}/prizePhotos/${x.pid}`); x.p._pic = null; }
    S.redraw(); log(S, x.cid, x.p.sponsor || 'Sponsor', `${up ? 'removed their' : 'took back a'} product/prize photo: ${x.p.title}`); S.toast(up ? 'Photo removed.' : 'Photo taken back.'); return;
  }
  if (a === 'send' && PH?.photo && $('#pic_ok').checked) {
    const {xs, sib, photo} = PH, vary = $('#pic_vary').checked, more = $('#pic_all')?.checked ? sib.map(q => ({cid: xs[0].cid, pid: q.id, p: q})) : [];
    close(); return send([...xs, ...more], photo, vary);
  }
}

// ---------- the organizer's side (Manage > Prizes) ----------
let O = {};
// hooks: {esc, toast, db, user, name, ST, full, can, award: prize => where it's given}
export function initPhotoReview(hooks) {
  O = hooks;
  document.addEventListener('click', e => { const t = e.target.closest('[data-picr]'); if (t) reviewClick(t).catch(x => O.toast('Could not save: ' + (x?.message || x))); });
}
// Photos being approved right now, and ones approved from this screen. The live feed can lag behind the save, so an approved
// photo leaves the list at once instead of waiting for it.
const busy = new Set(), done = new Set(), picKey = d => `${O.ST().cid}|${d.id}|${d.at}`;
const waiting = () => groupPhotos((O.ST().pics || []).filter(d => !done.has(picKey(d))), O.ST().prizes);
function redraw(cid) { const s = O.ST(); if (s.cid !== cid) return; if (s.tab === 'prizes') s.drawn = null; O.redraw(); }
const mayReview = () => O.full() || O.can('prizephotos');
// How many pictures are waiting, for the Dashboard and the Prizes tab. 0 for people who can't approve them.
export const photosWaiting = () => mayReview() ? waiting().length : 0;
export function photoReviewCard() {
  if (!mayReview()) return '';
  const s = O.ST(), esc = O.esc, full = O.full(), wait = waiting();
  // Approved ones, for taking down: the same picture on several prizes is one row.
  const live = full ? groupPhotos((s.prizes || []).filter(p => p.photo && p.photoBy === 'sponsor').map(p => ({id: p.id, state: 'live', photo: p.photo, vary: p.photoVary, sid: p.sponsorId, at: 0})), s.prizes, 'live') : [];
  const list = g => `<ul class="piclist">${g.items.map(({p}) => `<li>${esc(p.title)} <span class="sub">${O.award(p)}${awarded(p) ? ' · already awarded' : ''}</span></li>`).join('')}</ul>`;
  const ids = g => esc(g.items.map(x => x.p.id).join(','));
  const waitRow = g => { const cur = [...new Set(g.items.map(x => x.p.photo).filter(Boolean))], lock = !full && g.items.some(x => awarded(x.p)), on = g.items.some(x => busy.has(picKey(x.d)));
    return `<div class="picrev"><img class="picbig" src="${esc(g.photo)}" alt="New product/prize photo"><div class="grow"><b>${esc(g.sponsor || 'Sponsor')}</b>${g.vary ? ` <span class="pill">${VARY}</span>` : ''}${list(g)}
      ${cur.length ? `<div class="sub">Replaces: ${cur.map(c => `<img class="pzthumb" src="${esc(c)}" alt="Photo showing now">`).join(' ')}</div>` : ''}
      ${lock ? '<div class="sub">A prize here is already awarded, so an organizer has to approve this one.</div>' : ''}
      <div class="row wrap">${lock ? '' : `<button class="btn sm pri" data-picr="approve" data-at="${g.at}" data-ids="${ids(g)}" ${on ? 'disabled' : ''}>${on ? 'Approving…' : 'Approve'}</button>`}<button class="btn sm" data-picr="decline" data-ids="${ids(g)}" ${on ? 'disabled' : ''}>Decline</button></div></div></div>`; };
  return (wait.length ? `<div class="card"><h3 style="margin-top:0">Sponsor photos to approve <span class="sub">${wait.length}</span></h3><p class="sub">Once approved, everyone sees the picture as the product/prize photo. Check that it shows the prize, with no people, gift card codes, flyers, prices or QR codes.</p>${wait.map(waitRow).join('')}</div>` : '')
    + (live.length ? `<details class="card"><summary><b>Approved sponsor photos</b> <span class="sub">${live.length}</span></summary><p class="sub">Editing a common prize doesn’t change these. They aren’t copied to templates or new events.</p>${live.map(g => `<div class="picrev"><img class="picbig" src="${esc(g.photo)}" alt="Product/prize photo"><div class="grow"><b>${esc(g.sponsor || 'Sponsor')}</b>${list(g)}<button class="btn sm" data-picr="remove" data-ids="${ids(g)}">Remove photo</button></div></div>`).join('')}</details>` : '');
}
// A short reason for the sponsor. Resolves to the text, or '' if cancelled.
function pickReason() {
  return new Promise(res => {
    const ov = document.createElement('div'); ov.className = 'modal';
    ov.innerHTML = `<div class="modalbox" role="dialog" aria-modal="true" aria-labelledby="pr_h" style="max-width:460px"><h3 id="pr_h" style="margin-top:0">Decline this photo?</h3><p class="sub">The sponsor sees the reason and can send another picture.</p>
      ${[...REASONS, 'Other'].map((r, i) => `<label class="picck"><input type="radio" name="pr" value="${i}"><span>${r}</span></label>`).join('')}
      <input type="text" id="pr_other" maxlength="150" placeholder="What should they change?" aria-label="Other reason" hidden>
      <div class="row" style="margin-top:12px"><button class="btn" data-pr="no">Cancel</button><button class="btn warn" data-pr="ok" disabled>Decline</button></div></div>`;
    document.body.appendChild(ov);
    const why = () => { const i = ov.querySelector('[name=pr]:checked')?.value; return i === undefined ? '' : REASONS[i] || $('#pr_other').value.trim(); };
    ov.addEventListener('input', () => { $('#pr_other').hidden = ov.querySelector('[name=pr]:checked')?.value !== String(REASONS.length); ov.querySelector('[data-pr=ok]').disabled = !why(); });
    ov.addEventListener('click', e => { const b = e.target.closest('[data-pr]'); if (!b) return; const r = b.dataset.pr === 'ok' ? why() : ''; ov.remove(); res(r); });
  });
}
// Gives up waiting after 15 seconds, so the button never stays gray. Approving again is safe if the first try did get through.
const answered = pr => { let t; return Promise.race([pr, new Promise((_, no) => { t = setTimeout(() => no(new Error('no answer from the server. Check your signal and try again.')), 15000); })]).finally(() => clearTimeout(t)); };
async function reviewClick(t) {
  const a = t.dataset.picr, s = O.ST(), cid = s.cid, db = O.db(), base = 'contests/' + cid;
  const ps = t.dataset.ids.split(',').map(id => (s.prizes || []).find(p => p.id === id)).filter(Boolean), who = O.name();
  if (a === 'approve') {
    // What's approved is what was on screen: a photo the sponsor swapped or took back since then is left alone.
    // The check and the save are one step on the server. A plain read first could wait forever on an iPhone's stalled live
    // connection: the button stayed gray, nothing was saved and nothing said so.
    const seen = new Map((s.pics || []).map(d => [d.id, d])), keys = ps.map(p => seen.get(p.id)).filter(Boolean).map(picKey), ok = [];
    keys.forEach(k => busy.add(k)); redraw(cid);
    try {
      for (const p of ps) {
        const d = seen.get(p.id); if (!d) continue;
        const prize = `${base}/prizes/${p.id}`, pic = `${base}/prizePhotos/${p.id}`;
        const r = await answered(db.guarded([prize, pic], ([q, now]) => {
          if (!now && q?.photoBy === 'sponsor' && q.photo === d.photo) return 'already';   // an earlier try, or another organizer
          if (!q || !now || now.state !== 'waiting' || now.at !== d.at || now.photo !== d.photo) return 'changed';
          return [{path: prize, update: {photo: now.photo, photoBy: 'sponsor', photoVary: !!now.vary}}, {path: pic, del: true}];
        }));
        if (r === true || r === 'already') { ok.push(p); done.add(picKey(d)); }
      }
    } finally {
      keys.forEach(k => busy.delete(k)); redraw(cid);
      if (ok.length) log(O, cid, who, `approved a product/prize photo from ${ok[0].sponsor || 'a sponsor'}: ${names(ok)}`);
    }
    O.toast(ok.length === ps.length ? '✓ Photo approved. Everyone can see it now.' : ok.length ? `Approved for ${ok.length} of ${ps.length} prizes. The sponsor changed the rest.` : 'The sponsor just changed this photo. Check the new one.'); return;
  }
  if (a === 'decline') {
    const why = await pickReason(); if (!why) return;
    for (const p of ps) await db.set(`${base}/prizePhotos/${p.id}`, {state: 'declined', reason: why});
    log(O, cid, who, `declined a product/prize photo from ${ps[0]?.sponsor || 'a sponsor'}: ${names(ps)} (${why})`); O.toast('Photo declined. The sponsor sees the reason.'); return;
  }
  if (a === 'remove') {
    if (await ask({title: 'Remove this photo?', message: `It comes off ${plural(ps.length, 'prize')} right away.`, input: false, ok: 'Remove', danger: true}) === null) return;
    for (const p of ps) await db.set(`${base}/prizes/${p.id}`, {photo: p.common && p.linked !== false ? (s.commons || []).find(g => g.id === p.common)?.photo || '' : '', photoBy: '', photoVary: false});
    log(O, cid, who, `removed a sponsor’s product/prize photo: ${names(ps)}`); O.toast('Photo removed.');
  }
}
