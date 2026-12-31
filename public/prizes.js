// Manage → Prizes (phase 1): plan prizes per class place and special awards, match winners when staff mark a
// class's results final, hand-off tracking, and the public prize displays (event page, results, TV podium).
// contests/{cid}/prizes/{id} = {award: {type:'place', classId, place} | {type:'special', title}, kind, title, about,
//   value, sponsor, sponsorUrl, cosponsors (lib/credit.js), photo, photoBy: 'sponsor' and photoVary when it's an approved sponsor photo, order, winner: {scoreId, uid, display, carNumber, source, at, reason} | {tie}, handoff, ts}
// The event keeps prizeFinal {classId: time}, prizeSkip {classId: [score ids]} and prizeShowValue.
import {paint} from './lib/paint.js';
import {PLACES, KINDS, kindName, HANDOFF, placeWinners, matchPrizes, typeOrder, prizeSort} from './lib/prizes.js';
import {rankClass} from './lib/scoring.js';
import {shrinkPhoto} from './profile.js';
import {ask} from './lib/ask.js';
import {publicName} from './contacts.js';
import {sponsorById, MAKE, makeName, deliveryHTML} from './sponsors.js';
import {keepSponsorPhoto, prizeThumb, varyLine} from './lib/prizephoto.js';
import {eventDays} from './lib/regwindow.js';
import {initPlus, plusWatches, templatesCard, inventoryCard, numbersCard, stockOnHandoff} from './prizeplus.js';
export {applyPlan} from './prizeplus.js';
import {staffRaffleWatch, raffleCard, perksCard} from './raffle.js';
import {scalesOf} from './showshine.js';
import {initPhotoReview, photoReviewCard} from './prizephoto.js';
import {syncCommon, withNewClasses, ticked, boxId, same, otherSponsors, ENGRAVE, engraveText} from './commonprizes.js';
import {creditsOf, creditText, listOf, sameSponsors} from './lib/credit.js';
import {sponsorSelect, sponsorMore, wireSponsor, readSponsor, sponsorSome} from './sponsorpick.js';
import {fmtDays} from './lib/regwindow.js';
import {isTold, winKey} from './lib/resultsmail.js';
import {resultsMailCard, mailSent} from './resultsmail.js';
let G = {};
const $ = s => document.querySelector(s);
const esc = s => G.esc(s);
const ord = n => ['', '1st', '2nd', '3rd'][n] || n + 'th';
const money = v => Number(v) > 0 ? '$' + (Math.round(Number(v) * 100) / 100).toLocaleString('en-US') : '';
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';

export function initPrizes(deps) {
  G = deps; initPhotoReview({...deps, award: p => awardName(p.award)}); initPlus(G, {P: () => P(), C: () => C(), ST: () => ST()});
  document.addEventListener('click', e => { const t = e.target.closest('[data-pz]'); if (t) click(t).catch(x => G.toast('Could not save: ' + (x?.message || x))); });
  document.addEventListener('change', e => { const t = e.target.closest('[data-pzc]'); if (t) change(t).catch(x => G.toast('Could not save: ' + (x?.message || x))); });
}
const ST = () => G.ST(), P = () => ST().prizes || [], C = () => ST().c || {};
const isFinal = classId => !!C().prizeFinal?.[classId];
const types = () => typeOrder(C(), C().compId ? G.comp?.(C().compId) : null);
const forPlace = (classId, place) => prizeSort(P().filter(p => p.award?.type === 'place' && p.award.classId === classId && Number(p.award.place) === place), types(), C().prizeSeq?.[classId]);
// ---------- display order ----------
function orderCard() {
  const c = C(), comp = c.compId ? G.comp?.(c.compId) : null, own = !!c.prizeOrder?.types?.length, t = types();
  const custom = Object.keys(c.prizeSeq || {}).filter(k => c.prizeSeq[k]?.length).length;
  return `<details class="card"><summary><b>Prize order</b> <span class="sub">${t.map(kindName).join(', ')}${own ? ' (this event)' : comp?.prizeOrder?.types?.length ? ' (competition default)' : ''}</span></summary>
    <p class="sub">Prizes in each class place are listed by type in this order, then by value (highest first). Use the arrows on a prize in a class to set that class's own order.</p>
    <ol class="potypes">${t.map((k, i) => `<li><span class="grow">${esc(kindName(k))}</span><button class="btn sm" data-pz="tup" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button class="btn sm" data-pz="tdn" data-i="${i}" ${i < t.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button></li>`).join('')}</ol>
    <div class="row wrap">${comp ? `<button class="btn sm" data-pz="tdefault">Make this the ${esc(comp.name)} default</button>` : ''}${own ? '<button class="btn sm" data-pz="tuse">Use the competition default</button>' : ''}${custom ? `<button class="btn sm" data-pz="seqclear">Clear custom order in ${custom} class${custom === 1 ? '' : 'es'}</button>` : ''}</div>
    <p class="sub">Changing the order here applies to this event only. New events start from the competition default.</p></details>`;
}
// Move one prize up or down within its class place; the class then keeps its own order.
async function movePrize(id, dir) {
  const p = P().find(x => x.id === id); if (p?.award?.type !== 'place') return;
  const k = p.award.classId, list = forPlace(k, Number(p.award.place)), i = list.findIndex(x => x.id === id), j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  const seq = PLACES.flatMap(pl => pl === Number(p.award.place) ? list.map(x => x.id) : forPlace(k, pl).map(x => x.id));
  await G.db().set('contests/' + ST().cid, {prizeSeq: {[k]: seq}});
}
const specials = () => { const m = new Map(); P().filter(p => p.award?.type === 'special').forEach(p => { const k = p.award.title || 'Special award'; m.set(k, [...(m.get(k) || []), p]); }); return m; };
const rowsFor = classId => rankClass((ST().scores || []).filter(s => s.classId === classId));

// ---------- public: event page, results, TV ----------
export function prizeInfoHTML() {
  const c = C(), list = P(); if (!list.length) return '';
  const showVal = !!c.prizeShowValue;
  const item = p => { const all = creditsOf(p, id => sponsorById(c.compId, id)), sp = p.sponsorId ? sponsorById(c.compId, p.sponsorId) : null;
    const nm = listOf(all.map(s => { const url = safeUrl(s.url); return url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s.name); }));
    const logos = all.filter((s, i) => s.logo && (i || p.photo));   // without a photo, the first sponsor's logo is already the picture
    return `${prizeThumb(p, sp?.logo, esc)}<span>${esc(p.title)}${showVal && money(p.value) ? ` <span class="sub">(${money(p.value)})</span>` : ''}${nm ? ` <span class="sub">from ${nm}</span>` : ''}${varyLine(p)}</span>${logos.length ? `<span class="pzlogos">${logos.map(s => `<img class="pzsplogo" src="${esc(s.logo)}" alt="${esc(s.name)}">`).join('')}</span>` : ''}`; };
  const cls = (c.classes || []).map(k => {
    const lines = PLACES.map(pl => { const ps = forPlace(k.id, pl); return ps.length ? `<div class="pzpub"><b>${ord(pl)}</b><div>${ps.map(p => `<div class="pzitem">${item(p)}</div>`).join('')}</div></div>` : ''; }).join('');
    return lines ? `<div class="pzcls"><div class="sec">${esc(k.name)}</div>${lines}</div>` : '';
  }).join('');
  const grp = (t, ps) => ps.length ? `<div class="pzcls"><div class="sec">${esc(t)}</div><div class="pzpub"><b></b><div>${ps.map(p => `<div class="pzitem">${item(p)}</div>`).join('')}</div></div></div>` : '';
  const sp = [...specials()].map(([t, ps]) => grp(t, ps)).join('') + (c.showShine?.on ? scalesOf(c).map(s => grp('Best in Show ' + s, bisFor(s))).join('') : '') + grp('Raffle and door prizes', P().filter(p => p.award?.type === 'raffle'));
  return cls || sp ? `<div class="card"><h3>Prizes</h3>${cls}${sp}</div>` : '';
}
// Under a podium spot, once that class is final: the prizes this driver actually won (after any moving up).
export function prizeLine(row) {
  if (!row || !isFinal(row.classId)) return '';
  const ps = P().filter(p => p.award?.type === 'place' && p.award.classId === row.classId && p.winner?.scoreId === row.id); if (!ps.length) return '';
  return `<div class="pzline">${ps.map(p => esc(p.title) + (creditText(p) ? ` <span>from ${esc(creditText(p))}</span>` : '')).join(' + ')}</div>`;
}

// ---------- Manage → Prizes ----------
function staffWatches() {
  const s = ST(); if (s.pzWatch === s.cid) return; s.pzWatch = s.cid;
  const u1 = G.db().watch(`contests/${s.cid}/prizeCodes`, l => { s.codes = Object.fromEntries((l || []).map(x => [x.id, x])); if (s.tab === 'prizes') { s.drawn = null; G.redraw(); } });
  const u2 = G.db().watch(`contests/${s.cid}/shipping`, l => { s.shipping = Object.fromEntries((l || []).map(x => [x.id, x])); if (s.tab === 'prizes') { s.drawn = null; G.redraw(); } });
  const u3 = G.db().watch(`contests/${s.cid}/commonPrizes`, l => { s.commons = (l || []).sort((a, b) => (a.order || 0) - (b.order || 0)); if (s.tab === 'prizes') { s.drawn = null; G.redraw(); } });
  const u4 = G.db().watch(`contests/${s.cid}/prizeDelivery`, l => { s.deliv = Object.fromEntries((l || []).map(x => [x.id, x])); if (s.tab === 'prizes') { s.drawn = null; G.redraw(); } });
  G.addUnsub(() => { u1(); u2(); u3(); u4(); if (ST()) ST().pzWatch = null; });
}
const awardName = a => a?.type === 'place' ? `${esc((C().classes || []).find(k => k.id === a.classId)?.name || '')}, ${ord(a.place)}` : a?.type === 'bis' ? `Best in Show ${esc(a.scale)}` : a?.type === 'raffle' ? 'Raffle / door prize' : esc(a?.title || 'Special award');
const bisFor = s => P().filter(p => p.award?.type === 'bis' && p.award.scale === s).sort((a, b) => (a.order || 0) - (b.order || 0));
export const addPrize = award => editor({award, kind: award.type === 'raffle' ? 'product' : 'trophy'});
// Best in Show winners from the vote: each scale's prizes go to that scale's winner.
export async function setBisWinners(winners) {
  const ents = ST().ssEntries || [];
  for (const p of P().filter(p => p.award?.type === 'bis')) {
    const uid = winners?.[p.award.scale], e = ents.find(x => x.id === uid);
    await G.db().set(`contests/${ST().cid}/prizes/${p.id}`, {winner: e ? {uid: e.id, display: e.display || '', carNumber: e.carNumber || '', source: 'vote', at: Date.now()} : null, handoff: 'pending'});
  }
}
function bisSection() {
  if (!C().showShine?.on) return '';
  return `<h2 style="margin-top:22px">Best in Show</h2><p class="sub">Winners come from the Show and Shine vote (Manage → Show &amp; Shine). Prizes here go to each scale's winner when you confirm the vote.</p>${scalesOf(C()).map(s => {
    const ps = bisFor(s), w = ps.find(p => p.winner)?.winner;
    return `<div class="card"><h3 style="margin:0">Best in Show ${esc(s)}</h3>${w ? `<div class="pzwin"><span class="pill">Winner</span> <b>${esc(G.dn(w))}</b></div>${notifyRow(ps, `data-b="${esc(s)}"`)}${ps.map(p => `<div class="pzhand"><span class="sub">${esc(p.title)}:</span> ${handoffSel(p)}</div>${shipTo(p)}`).join('')}` : ''}
      ${ps.map(prizeChip).join('')}<button class="btn sm" data-pz="addbis" data-s="${esc(s)}">+ Prize</button></div>`; }).join('')}`;
}
const ORG_ONLY = ['edit', 'del', 'addcommon', 'newspecial', 'addsp', 'cpedit', 'relink', 'cpsome', 'notify', 'notifytest', 'nudge', 'tuse', 'tup', 'tdn', 'tdefault', 'mup', 'mdn', 'seqclear', 'ctall', 'ctnone', 'ctcol', 'ctrow', 'nophoto', 'save'];
export function prizesTab() {
  staffWatches(); plusWatches(); staffRaffleWatch();
  const c = C(), cls = c.classes || [];
  const head = `<div class="card"><h3>Prizes</h3><p class="sub">Plan what 1st, 2nd and 3rd win in each class, plus any special awards. When a class is done, press <b>Results are final</b>: its prizes go to the top three by the rulesheet (lowest score, then fastest time). Prizes show on the event page, and on results and the TV once a class is final.</p>
  <label class="f" style="font-weight:400"><input type="checkbox" data-pzc="showval" ${c.prizeShowValue ? 'checked' : ''}> Show prize values on the public event page</label></div>`;
  const body = cls.map(k => classCard(k)).join('') || '<div class="card"><p class="muted">Add classes in Setup first.</p></div>';
  const sp = [...specials()].map(([t, ps]) => specialCard(t, ps)).join('');
  setTimeout(ensureCommons, 0);
  // Moderators with the prizes or voting job get the contest-day parts only: winners, handing prizes over, the raffle
  // and Best in Show. Planning prizes, costs, stock, templates and sponsors stays with organizers.
  if (G.full && !G.full()) {
    paint(G.$tb(), `<div class="card"><h3>Prizes</h3><p class="sub">Record winners and hand prizes over. Prize planning is done by the organizers.</p></div>` + photoReviewCard() + (G.can('prizes') ? raffleCard() + body : '') + (G.can('vote') ? bisSection() : '') + (G.can('prizes') && sp ? `<h2 style="margin-top:22px">Special awards</h2>${sp}` : ''));
    G.$tb().querySelectorAll('[data-pz]').forEach(el => { if (ORG_ONLY.includes(el.dataset.pz)) el.hidden = true; });
    return;
  }
  paint(G.$tb(), head + photoReviewCard() + resultsMailCard() + commonsCard() + orderCard() + makeBoard() + templatesCard() + inventoryCard() + numbersCard() + raffleCard() + perksCard() + body + bisSection() + `<h2 style="margin-top:22px">Special awards</h2><p class="sub">Awards not tied to a class place, such as hard luck or a judge's pick. You choose the winner.</p>${sp}<button class="btn" data-pz="newspecial">+ Special award</button>`);
}
// ---------- common prizes ----------
const commons = () => ST().commons || [];
const clsName = id => (C().classes || []).find(k => k.id === id)?.name || '';
function engraveLine(p) {
  const t = engraveText(p, C(), p.award?.type === 'place' ? clsName(p.award.classId) : '', fmtDays(C()));
  return t ? `<div class="sub">Trophy reads: ${esc(t)}${p.engrave?.fields?.includes('name') && !p.winner ? ' · (winner’s name)' : ''}</div>` : '';
}
const winnerFor = (classId, place) => isFinal(classId) ? forPlace(classId, place).find(p => p.winner)?.winner || null : null;
let syncing = false;
async function ensureCommons() {
  const s = ST(); if (syncing || !s.commons || !s.prizes || s.tab !== 'prizes') return; syncing = true;
  try {
    const cls = C().classes || [];
    for (const g of commons()) {
      const upd = withNewClasses(g, cls); if (upd) { await G.db().set(`contests/${s.cid}/commonPrizes/${g.id}`, upd); Object.assign(g, upd); }
      await syncCommon(G.db(), s.cid, g, cls, P(), s.costs || {}, winnerFor);
    }
  } finally { syncing = false; }
}
function commonsCard() {
  const cls = C().classes || [];
  const grid = g => `<table class="cpgrid"><thead><tr><th></th>${PLACES.map(pl => `<th><button class="btn sm" data-pz="ctcol" data-g="${esc(g.id)}" data-pl="${pl}" title="Tick or untick ${ord(pl)} in every class">${ord(pl)}</button></th>`).join('')}</tr></thead><tbody>
    ${cls.map(k => { const box = pl => P().find(p => p.id === boxId(g.id, k.id, pl));
      return `<tr><th><button class="btn sm link" data-pz="ctrow" data-g="${esc(g.id)}" data-k="${esc(k.id)}" title="Tick or untick every place in this class">${esc(k.name)}</button></th>${PLACES.map(pl => `<td><label class="cpbox"><input type="checkbox" data-pzc="tick" data-g="${esc(g.id)}" data-k="${esc(k.id)}" data-pl="${pl}" ${ticked(g, k.id, pl) ? 'checked' : ''}>${box(pl)?.linked === false ? '<span class="cpx" title="Customized in the class">*</span>' : ''}</label></td>`).join('')}</tr>`; }).join('')}</tbody></table>`;
  const n = g => cls.reduce((t, k) => t + PLACES.filter(pl => ticked(g, k.id, pl)).length, 0);
  return `<details class="card" open><summary><b>Common prizes</b> <span class="sub">${commons().length ? `${commons().length} prize${commons().length === 1 ? '' : 's'} for many class places` : 'enter a prize once, tick which classes and places get it'}</span></summary>
    <p class="sub">Enter a prize once and tick each class and place that gets it. Editing it here changes every ticked box. Editing one from its class below makes that one <b>customized</b> (*), unless you only change its sponsor. Prizes added in a class card are given in addition to these.</p>
    ${commons().map(g => `<div class="cprow"><div class="row" style="align-items:center;gap:8px">${g.photo ? `<img class="pzthumb" src="${esc(g.photo)}" alt="">` : ''}<div class="grow"><b>${esc(g.autoName ? `“{Class} {Place} Place ${g.title}”` : g.title)}</b> <span class="pill w">${esc(kindName(g.kind))}</span>
        <div class="sub">${[money(g.value), creditText(g) ? 'from ' + esc(creditText(g)) : '', `${n(g)} class place${n(g) === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</div>${otherSponsors(g, cls, P()).map(([who, at]) => `<div class="sub"><b>${esc(who)}:</b> ${esc(at.join(', '))}</div>`).join('')}</div>
        <button class="btn sm" data-pz="cpedit" data-g="${esc(g.id)}">Edit</button></div>
      ${cls.length ? grid(g) : '<p class="muted">Add classes in Setup first.</p>'}
      <div class="row wrap" style="align-items:center"><button class="btn sm" data-pz="ctall" data-g="${esc(g.id)}">Tick all</button><button class="btn sm" data-pz="ctnone" data-g="${esc(g.id)}">Untick all</button>${n(g) ? `<button class="btn sm" data-pz="cpsome" data-g="${esc(g.id)}">Change sponsor for some…</button>` : ''}
        <label class="sub" style="font-weight:400"><input type="checkbox" data-pzc="newcls" data-g="${esc(g.id)}" ${g.newClasses ? 'checked' : ''}> Tick classes added later too</label></div></div>`).join('')}
    <div class="row wrap"><button class="btn sm pri" data-pz="addcommon" data-kind="trophy">+ Trophy for every class</button><button class="btn sm" data-pz="addcommon" data-kind="giftcard">+ Common prize</button></div></details>`;
}
// Change which boxes a common prize covers. Asks first before taking away a prize that's already been given out or customized.
async function setTicks(g, ticks) {
  const cls = C().classes || [], gone = [];
  cls.forEach(k => PLACES.forEach(pl => { if (ticked(g, k.id, pl) && !(ticks[k.id] || []).includes(pl)) { const b = P().find(p => p.id === boxId(g.id, k.id, pl)); if (b && (b.linked === false || b.ownSponsor || (b.winner && b.handoff && b.handoff !== 'pending'))) gone.push(b); } }));
  if (gone.length && await ask({title: 'Remove these prizes?', message: `${gone.map(b => b.title).join(', ')} ${gone.length === 1 ? 'is' : 'are'} customized, from another sponsor, or already handed out. Unticking removes ${gone.length === 1 ? 'it' : 'them'} from the event.`, input: false, ok: 'Remove', danger: true}) === null) { ST().drawn = null; G.redraw(); return; }
  await G.db().set(`contests/${ST().cid}/commonPrizes/${g.id}`, {ticks: null}); await G.db().set(`contests/${ST().cid}/commonPrizes/${g.id}`, {ticks});
  g = {...g, ticks}; await syncCommon(G.db(), ST().cid, g, cls, P(), ST().costs || {}, winnerFor);
}
const allTicks = (g, on) => Object.fromEntries((C().classes || []).map(k => [k.id, on ? [...PLACES] : []]));
const tickCopy = g => Object.fromEntries((C().classes || []).map(k => [k.id, PLACES.filter(pl => ticked(g, k.id, pl))]));

function prizeChip(p) {
  return `<div class="pzchip">${p.photo ? `<img class="pzthumb" src="${esc(p.photo)}" alt="">` : '<span class="pzthumb pznoimg"></span>'}<div class="grow"><b>${esc(p.title)}</b> <span class="pill w">${esc(kindName(p.kind))}</span>${p.kind === 'egift' ? (ST().codes?.[p.id]?.code ? ' <span class="pill">code ready</span>' : ' <span class="pill bad">code needed</span>') : ''}${p.common ? (p.linked === false ? ` <span class="pill w">customized</span> <button class="btn sm" data-pz="relink" data-id="${esc(p.id)}">Re-link to common</button>` : ` <span class="pill">common</span>${p.ownSponsor ? ' <span class="pill w">own sponsor</span>' : ''}`) : ''}${engraveLine(p)}
    <div class="sub">${[money(p.value), creditText(p) ? 'from ' + esc(creditText(p)) : '', p.make?.needed ? `${esc(makeName(p.make.status))}${p.make.by ? ' by ' + esc(p.make.by) : ''}` : ''].filter(Boolean).join(' · ')}</div></div>${p.award?.type === 'place' && forPlace(p.award.classId, Number(p.award.place)).length > 1 ? `<span class="pzmove"><button class="btn sm" data-pz="mup" data-id="${esc(p.id)}" aria-label="Move up">\u2191</button><button class="btn sm" data-pz="mdn" data-id="${esc(p.id)}" aria-label="Move down">\u2193</button></span>` : ''}<button class="btn sm" data-pz="edit" data-id="${esc(p.id)}">Edit</button></div>`;
}
function shipTo(p) {
  const a = p.winner?.uid && ST().shipping?.[p.winner.uid];
  if (!['ship', 'shipped', 'owed'].includes(p.handoff)) return '';
  return a ? `<div class="sub pzaddr">Ship to: ${esc([a.name, a.line1, a.line2, [a.city, a.state, a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', '))}</div>` : '<div class="sub pzaddr">No shipping address yet. The winner adds it in My garage → My prizes.</div>';
}
function handoffSel(p) {
  return `<select data-pzc="handoff" data-id="${esc(p.id)}" class="pzsel">${HANDOFF.map(([v, l]) => `<option value="${v}" ${(p.handoff || 'pending') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>${p.handoff === 'shipped' || p.handoff === 'ship' ? `<input class="pztrack" data-pzc="tracking" data-id="${esc(p.id)}" placeholder="Tracking number" value="${esc(p.tracking || '')}">` : ''}`;
}
function winnerBlock(k, place, ps) {
  const fin = isFinal(k.id); if (!fin) return '';
  const w = ps[0]?.winner;
  if (!ps.length) { const hit = placeWinners(rowsFor(k.id), C().prizeSkip?.[k.id] || [])[place]; return hit ? `<div class="sub">${hit.row ? esc(G.dn(hit.row)) : 'Tie'} · no prize planned</div>` : ''; }
  if (!w) return '<div class="sub">No finisher for this place.</div>';
  if (w.tie) return `<div class="note">Tie (same score and time): choose who gets ${ord(place)}. ${w.tie.map(x => `<button class="btn sm" data-pz="pick" data-k="${esc(k.id)}" data-pl="${place}" data-s="${esc(x.scoreId)}">${esc(x.display)}</button>`).join(' ')}</div>`;
  return `<div class="pzwin"><span class="pill">Winner</span> <b>${esc(G.dn(w))}</b>${w.source === 'manual' ? ' <span class="sub">(set by hand)</span>' : ''}
    <button class="btn sm" data-pz="next" data-k="${esc(k.id)}" data-pl="${place}">Give to next place</button><button class="btn sm" data-pz="change" data-k="${esc(k.id)}" data-pl="${place}">Change winner</button></div>
    ${ps.map(p => `<div class="pzhand"><span class="sub">${esc(p.title)}:</span> ${handoffSel(p)}</div>${shipTo(p)}`).join('')}`;
}
function notifyRow(ps, attr) {
  const won = ps.filter(p => p.winner?.uid); if (!won.length) return '';
  const sent = won.filter(p => isTold(C(), p)).length, late = mailSent(C());
  return `<div class="row pznotify" style="align-items:center"><button class="btn sm ${late && sent < won.length ? 'pri' : ''}" data-pz="notify" ${attr}>${sent ? (sent < won.length ? 'Send to the rest' : 'Send again') : late ? 'Send prize email' : 'Tell winners now'}</button>
    <button class="btn sm" data-pz="notifytest" ${attr}>Send me a test</button><span class="sub">${sent ? `Sent for ${sent} of ${won.length} prize${won.length === 1 ? '' : 's'}.` : late ? 'Not in the results and prizes email. Sends each winner an email and phone alert.' : 'Winners get these in the results and prizes email. This sends a separate email sooner.'}</span></div>`;
}
function classCard(k) {
  const fin = isFinal(k.id), n = (ST().scores || []).filter(s => s.classId === k.id && s.status === 'final').length;
  return `<div class="card" id="pzclass_${esc(k.id)}"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">${esc(k.name)}</h3>
    ${fin ? `<span><span class="pill">Results final</span> <button class="btn sm" data-pz="reopen" data-k="${esc(k.id)}">Reopen</button></span>` : `<button class="btn sm pri" data-pz="final" data-k="${esc(k.id)}">Results are final</button>`}</div>
    ${fin ? notifyRow(P().filter(p => p.award?.type === 'place' && p.award.classId === k.id), `data-k="${esc(k.id)}"`) : `<p class="sub">${n} finished run${n === 1 ? '' : 's'} so far.</p>`}
    ${PLACES.map(pl => { const ps = forPlace(k.id, pl); return `<div class="pzplace"><div class="pzph">${ord(pl)}</div><div class="grow">${winnerBlock(k, pl, ps)}${ps.map(prizeChip).join('')}<button class="btn sm" data-pz="add" data-k="${esc(k.id)}" data-pl="${pl}">+ Prize</button></div></div>`; }).join('')}</div>`;
}
function specialCard(title, ps) {
  const w = ps.find(p => p.winner?.display)?.winner;
  return `<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">${esc(title)}</h3><button class="btn sm" data-pz="spwin" data-t="${esc(title)}">${w ? 'Change winner' : 'Choose winner'}</button></div>
    ${w ? `<div class="pzwin"><span class="pill">Winner</span> <b>${esc(w.display)}</b></div>${notifyRow(ps, `data-t="${esc(title)}"`)}${ps.map(p => `<div class="pzhand"><span class="sub">${esc(p.title)}:</span> ${handoffSel(p)}</div>${shipTo(p)}`).join('')}` : ''}
    ${ps.map(prizeChip).join('')}<button class="btn sm" data-pz="addsp" data-t="${esc(title)}">+ Prize</button></div>`;
}

// Everything someone still has to make, across the event's prizes.
function makeBoard() {
  const list = P().filter(p => p.make?.needed).sort((a, b) => String(a.make.by || '9').localeCompare(String(b.make.by || '9')));
  const comp = C().compId; if (!list.length) return comp ? `<p class="sub"><a href="#/k/${esc(comp)}/sponsors">Manage sponsors and Sponsor access →</a></p>` : '';
  const where = p => p.award?.type === 'place' ? `${esc((C().classes || []).find(k => k.id === p.award.classId)?.name || '')}, ${ord(p.award.place)}` : esc(p.award?.title || '');
  const today = new Date().toLocaleDateString('en-CA');
  const rank = {progress: 0, todo: 1, made: 2, delivered: 3}, stOf = p => p.make.status in rank ? p.make.status : 'todo';
  const late = p => ['todo', 'progress'].includes(stOf(p)) && p.make.by && p.make.by < today;
  const left = list.filter(p => stOf(p) !== 'delivered').length, waiting = list.filter(p => stOf(p) === 'delivered' && !p.make.received).length;
  const counts = Object.keys(rank).map(s => [s, list.filter(p => stOf(p) === s).length]).filter(x => x[1]);
  list.sort((a, b) => (late(b) - late(a)) || rank[stOf(a)] - rank[stOf(b)] || (!!a.make.received - !!b.make.received));
  // Overdue prizes by sponsor, for the "Nudge" button (one reminder email a day per sponsor per event).
  const lateBy = new Map(); list.filter(late).forEach(p => { if (p.sponsorId) lateBy.set(p.sponsorId, [...(lateBy.get(p.sponsorId) || []), p]); });
  const nudged = sid => (C().nudges?.[sid] && new Date(C().nudges[sid]).toLocaleDateString('en-CA') === today);
  return `<details class="card" open><summary><b>Make and deliver</b> <span class="sub">${left ? `${left} of ${list.length} still to be delivered` : 'everything delivered'}${lateBy.size ? ` \u00b7 <b class="bad">${list.filter(late).length} overdue</b>` : ''}${waiting ? ` \u00b7 ${waiting} to check off as received` : ''}</span></summary><p class="sub">Sponsors check these off on their own page. ${counts.map(([s, n]) => `<span class="pill st-${s}">${n} ${esc(makeName(s).toLowerCase())}</span>`).join(' ')} ${comp ? `<a href="#/k/${esc(comp)}/sponsors">Sponsors →</a>` : ''}</p>
    ${[...lateBy.entries()].map(([sid, ps]) => `<div class="note row" style="align-items:center"><span class="grow"><b>${esc(ps[0].sponsor || 'A sponsor')}</b> has ${ps.length} overdue prize${ps.length === 1 ? '' : 's'}.</span>${nudged(sid) ? '<span class="pill">Nudged today</span>' : `<button class="btn sm pri" data-pz="nudge" data-s="${esc(sid)}">Nudge ${esc(ps[0].sponsor || 'sponsor')}</button>`}</div>`).join('')}
    ${list.map(p => `<div class="pzhand spitem st-${stOf(p)}"><span class="grow"><b>${esc(p.title)}</b> ${late(p) ? '<span class="pill bad">Overdue</span> ' : ''}${p.make.received ? '<span class="pill st-delivered">Received \u2713</span> ' : ''}<span class="sub">${where(p)}${p.sponsor ? ' · ' + esc(p.sponsor) : ''}${p.make.by && stOf(p) !== 'delivered' ? ' · by ' + esc(p.make.by) : ''}</span>${stOf(p) === 'delivered' ? deliveryHTML(ST().deliv?.[p.id], p.make.how) : ST().deliv?.[p.id]?.note ? `<div class="sub">Note: ${esc(ST().deliv[p.id].note)}</div>` : ''}</span>
      ${stOf(p) === 'delivered' ? `<label class="pzrcv"><input type="checkbox" data-pzc="received" data-id="${esc(p.id)}" ${p.make.received ? 'checked' : ''}> Received</label>` : ''}
      <select class="pzsel" data-pzc="make" data-id="${esc(p.id)}">${MAKE.map(([v, l]) => `<option value="${v}" ${stOf(p) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`).join('')}</details>`;
}
// ---------- editor ----------
function editor(p) {
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'pzm';
  const a = p.award || {}, where = a.type === 'common' ? 'every class place you tick on the Common prizes card' : awardName(a);
  ov.innerHTML = `<div class="modalbox"><h2 style="margin-top:0">${p.id ? 'Edit prize' : 'Add a prize'}</h2><p class="sub">For ${where}</p>
    <label class="f">What it is</label><select id="pz_kind">${KINDS.map(([v, l]) => `<option value="${v}" ${(p.kind || 'trophy') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <label class="f">Title</label><input type="text" id="pz_title" placeholder="1st place trophy">
    ${(ST().inv || []).length ? `<label class="f">From inventory <span class="muted">(optional: takes one from stock when handed out)</span></label><select id="pz_inv"><option value="">Not from inventory</option>${(ST().inv || []).map(x => `<option value="${esc(x.id)}" ${p.inventoryId === x.id ? 'selected' : ''}>${esc(x.name)} (${Number(x.qty) || 0} on hand)</option>`).join('')}</select>` : ''}
    ${a.type === 'common' ? `<label class="f" style="font-weight:400"><input type="checkbox" id="pz_auto" ${(p.autoName ?? (p.kind || 'trophy') === 'trophy') ? 'checked' : ''}> Name each one by its class and place, like “Pro 1st Place <span id="pz_autot">${esc(p.title || 'Trophy')}</span>”</label>` : ''}
    ${p.common && p.linked !== false ? '<p class="note">This comes from a common prize. If you only change the sponsor, it still follows the common prize for everything else. Any other change makes it <b>customized</b>: later edits to the common prize won’t change it until you re-link it.</p>' : ''}
    ${a.type === 'common' && p.id && P().some(x => x.common === p.id && x.linked !== false && x.ownSponsor) ? '<p class="note">Some class places have their own sponsor. They keep it if you change the sponsor here.</p>' : ''}
    <div id="pz_engb" ${(p.kind || 'trophy') === 'trophy' ? '' : 'hidden'}><label class="f">Trophy text <span class="muted">(goes in the winner’s email)</span></label><div class="row wrap">${ENGRAVE.map(([v, l]) => `<label style="font-weight:400"><input type="checkbox" data-eng="${v}" ${(p.engrave ? p.engrave.fields?.includes(v) : !p.id) ? 'checked' : ''}> ${l}</label>`).join('')}</div>
      <input type="text" id="pz_engc" maxlength="80" placeholder="Extra line, e.g. Mini Rock Rumble 2027 (optional)"></div>
    <label class="f">Details <span class="muted">(optional)</span></label><textarea id="pz_about" rows="2" placeholder="3D-printed winch trophy with your name on it"></textarea>
    <div class="row wrap"><label class="f2">Value ($)<input type="number" id="pz_value" min="0" step="0.01"></label><label class="f2">Cost to you ($) <span class="muted">(staff only)</span><input type="number" id="pz_cost" min="0" step="0.01"></label>${sponsorSelect(p, C().compId, esc)}</div>
    ${sponsorMore(p, C().compId, esc)}
    ${C().compId ? `<p class="sub">Add sponsors, with logos and Sponsor access, on <a href="#/k/${esc(C().compId)}/sponsors" data-pz="cancel">the competition's Sponsors page</a>.</p>` : ''}
    <label class="f" style="font-weight:400"><input type="checkbox" id="pz_make" ${p.make?.needed ? 'checked' : ''}> Someone needs to make or produce this (3D print, engraving, generating a code)</label>
    <div id="pz_makeb" class="row wrap" ${p.make?.needed ? '' : 'hidden'}><label class="f2">Made by<input type="date" id="pz_by"></label><label class="f2">Status<select id="pz_ms">${MAKE.map(([v, l]) => `<option value="${v}" ${(p.make?.status || 'todo') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <div id="pz_codeb" ${p.kind === 'egift' ? '' : 'hidden'} class="pzcodeb"><label class="f">E-gift code <span class="muted">(only the winner, staff and the sponsor see it)</span></label><input type="text" id="pz_code" autocomplete="off" spellcheck="false" placeholder="Code to redeem">
      <label class="f">Terms the winner needs to know <span class="muted">(optional)</span></label><textarea id="pz_terms" rows="2" placeholder="Valid online only. One use."></textarea>
      <div class="row wrap" style="align-items:end"><label class="f2">Use by<input type="date" id="pz_exp"></label><label class="f" style="font-weight:400"><input type="checkbox" id="pz_noexp"> No expiry date</label></div></div>
    <label class="f">Product/prize photo <span class="muted">(${p.photo && p.photoBy === 'sponsor' ? 'from the sponsor, approved' : 'optional: the picture everyone sees for this prize'})</span></label><div class="row" style="align-items:center"><img id="pz_img" class="pzthumb big" alt="" ${p.photo ? '' : 'hidden'}><label class="btn sm">Choose photo<input type="file" accept="image/*" id="pz_file" hidden></label><button class="btn sm" data-pz="nophoto" ${p.photo ? '' : 'hidden'}>Remove photo</button></div>
    <div id="pz_msg"></div>
    <div class="row" style="margin-top:14px"><button class="btn pri" data-pz="save">Save prize</button><button class="btn" data-pz="cancel">Cancel</button>${p.id ? '<button class="btn warn" data-pz="del" style="margin-left:auto">Delete</button>' : ''}</div></div>`;
  document.body.appendChild(ov);
  // Values set as properties, never pasted into the markup.
  $('#pz_title').value = p.title || ''; $('#pz_about').value = p.about || ''; $('#pz_value').value = p.value || ''; wireSponsor(p);
  if (p.photo) $('#pz_img').src = p.photo;
  const start = eventDays(C()).start, dayBefore = start ? new Date(Date.parse(start + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10) : '';
  $('#pz_by').value = p.make?.by || dayBefore;
  $('#pz_make').addEventListener('change', e => { $('#pz_makeb').hidden = !e.target.checked; });
  $('#pz_kind').addEventListener('change', e => { $('#pz_codeb').hidden = e.target.value !== 'egift'; $('#pz_engb').hidden = e.target.value !== 'trophy'; });
  $('#pz_engc').value = p.engrave?.custom || '';
  $('#pz_title').addEventListener('input', e => { const t = $('#pz_autot'); if (t) t.textContent = e.target.value || 'Trophy'; });
  $('#pz_cost').value = a.type === 'common' ? (p.cost || '') : p.id && ST().costs?.[p.id] ? ST().costs[p.id] : '';
  $('#pz_inv')?.addEventListener('change', e => { const x = (ST().inv || []).find(y => y.id === e.target.value); if (!x) return;
    if (!$('#pz_title').value.trim()) $('#pz_title').value = x.name; $('#pz_kind').value = x.kind || $('#pz_kind').value; $('#pz_codeb').hidden = $('#pz_kind').value !== 'egift'; if (!$('#pz_cost').value && Number(x.cost)) $('#pz_cost').value = x.cost; });
  $('#pz_noexp').addEventListener('change', e => { $('#pz_exp').disabled = e.target.checked; });
  const k0 = p.id && ST().codes?.[p.id]; if (k0) { $('#pz_code').value = k0.code || ''; $('#pz_terms').value = k0.terms || ''; $('#pz_exp').value = k0.expires || ''; $('#pz_noexp').checked = !!k0.noExpiry; $('#pz_exp').disabled = !!k0.noExpiry; }
  ED = {p, photo: p.photo || ''};
  $('#pz_file').addEventListener('change', async e => { const f = e.target.files?.[0]; if (!f) return; $('#pz_msg').innerHTML = '<p class="muted">Shrinking photo…</p>';
    try { ED.photo = await shrinkPhoto(f); $('#pz_img').src = ED.photo; $('#pz_img').hidden = false; ov.querySelector('[data-pz=nophoto]').hidden = false; $('#pz_msg').innerHTML = ''; }
    catch (x) { $('#pz_msg').innerHTML = `<div class="note">${esc(x.message || 'That photo could not be read.')}</div>`; } });
  if (a.type === 'common') { $('#pz_codeb').innerHTML = '<p class="note">Each winner needs their own code: enter them on each class’s prize once the prizes are made.</p>'; if (!p.id && !p.title) $('#pz_title').value = p.kind === 'trophy' ? 'Trophy' : ''; }
  setTimeout(() => $('#pz_title')?.focus(), 40);
}
let ED = null;
async function saveEditor() {
  const p = ED.p, title = $('#pz_title').value.trim(); if (!title) { $('#pz_msg').innerHTML = '<div class="note">Give the prize a title.</div>'; return; }
  const doc = {award: p.award, kind: $('#pz_kind').value, title: title.slice(0, 120), about: $('#pz_about').value.trim().slice(0, 600), value: Math.max(0, Number($('#pz_value').value) || 0),
    photo: ED.photo || '', order: p.order ?? Date.now(), ts: Date.now()};
  // Photo not touched here: keep what's saved now, in case a sponsor's photo was approved while this was open.
  const live = p.id && p.award?.type !== 'common' && P().find(x => x.id === p.id), kept = doc.photo === (p.photo || '');
  if (kept && live) doc.photo = live.photo || '';
  const from = readSponsor(C().compId, p); if (from.error) { $('#pz_msg').innerHTML = `<div class="note">${esc(from.error)}</div>`; return; }
  Object.assign(doc, from);
  if (kept && live && keepSponsorPhoto(doc, live)) Object.assign(doc, {photoBy: 'sponsor', photoVary: !!live.photoVary});
  doc.inventoryId = $('#pz_inv')?.value || ''; if (p.stockTaken) doc.stockTaken = true;
  doc.make = $('#pz_make').checked ? {...(p.make || {}), needed: true, by: $('#pz_by').value || '', status: $('#pz_ms').value || 'todo'} : {needed: false};
  if (doc.make.needed && doc.make.status !== (p.make?.status || 'todo')) Object.assign(doc.make, {at: Date.now(), who: publicName(), whoUid: G.user?.()?.uid || ''});
  const engF = [...document.querySelectorAll('#pzm [data-eng]')].filter(x => x.checked).map(x => x.dataset.eng), engC = $('#pz_engc').value.trim().slice(0, 80);
  doc.engrave = doc.kind === 'trophy' && (engF.length || engC) ? {fields: engF, custom: engC} : null;
  if (p.award?.type === 'common') return saveCommon(p, doc);
  const cost = Math.max(0, Number($('#pz_cost').value) || 0);
  if (p.common) { doc.common = p.common; doc.linked = false;
    // Only who it's from (or how far along it is) changed: it stays linked to its common prize, with its own sponsor if that's different.
    const g = p.linked !== false && commons().find(x => x.id === p.common), due = x => x.make?.needed ? x.make.by || '' : null;
    if (g && kept && ['title', 'kind', 'about', 'value', 'inventoryId', 'engrave'].every(f => same(doc[f] || null, p[f] || null)) && due(doc) === due(p) && cost === (Number(ST().costs?.[p.id]) || 0)) {
      Object.assign(doc, {linked: true, ownSponsor: !sameSponsors(doc, g)});
      if (live?.photoBy === 'sponsor' && !doc.photoBy) doc.photo = g.photo || '';   // the old sponsor's own picture
    } }
  if (p.winner) doc.winner = p.winner; if (p.handoff) doc.handoff = p.handoff; if (p.tracking) doc.tracking = p.tracking;
  // A new prize for a place that's already final gets that place's current winner.
  if (!p.id && p.award?.type === 'place' && isFinal(p.award.classId)) { const w = forPlace(p.award.classId, p.award.place)[0]?.winner; if (w) doc.winner = w; }
  if (!p.id && p.award?.type === 'special') { const w = P().find(x => x.award?.type === 'special' && x.award.title === p.award.title && x.winner)?.winner; if (w) doc.winner = w; }
  const id = p.id || 'pz' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await G.db().set(`contests/${ST().cid}/prizes/${id}`, doc, false);
  if (cost || ST().costs?.[id] != null) await G.db().set(`contests/${ST().cid}/prizeCosts/${id}`, {cost}, false);
  if (doc.kind === 'egift') {
    const code = $('#pz_code').value.trim(), old = ST().codes?.[id];
    if (code || old) await G.db().set(`contests/${ST().cid}/prizeCodes/${id}`, {code: code.slice(0, 200), terms: $('#pz_terms').value.trim().slice(0, 1000), expires: $('#pz_noexp').checked ? '' : $('#pz_exp').value || '', noExpiry: $('#pz_noexp').checked, by: publicName(), at: Date.now()}, false);
  }
  $('#pzm')?.remove(); G.toast('Prize saved.');
}

async function saveCommon(p, doc) {
  const cls = C().classes || [], id = p.id || 'cg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const {award: _a, ...rest} = doc;
  const g = {...rest, id, autoName: !!$('#pz_auto')?.checked, cost: Math.max(0, Number($('#pz_cost').value) || 0),
    ticks: p.id ? tickCopy(p) : allTicks(p, doc.kind === 'trophy'), newClasses: p.id ? !!p.newClasses : doc.kind === 'trophy', seen: p.id ? (p.seen || cls.map(k => k.id)) : cls.map(k => k.id)};
  const {id: _i, ...save} = g;
  await G.db().set(`contests/${ST().cid}/commonPrizes/${id}`, save, false);
  $('#pzm')?.remove(); G.toast(p.id ? 'Common prize saved. Updating every linked class place\u2026' : doc.kind === 'trophy' ? 'Trophy added to every class place. Untick any that don\u2019t get one.' : 'Common prize added. Now tick the classes and places that get it.');
  await syncCommon(G.db(), ST().cid, g, cls, P(), ST().costs || {}, winnerFor);
}

// ---------- matching ----------
async function writeChanges(changes) {
  for (const ch of changes) await G.db().set(`contests/${ST().cid}/prizes/${ch.id}`, ch.winner ? {winner: ch.winner, handoff: 'pending'} : {winner: null, handoff: 'pending'});
}
async function rematch(classId) {
  await writeChanges(matchPrizes(P(), classId, rowsFor(classId), C().prizeSkip?.[classId] || [], ST().runs || []));
}
// A score changed after its class was final: the winners may be different now. Says who would win what and asks first,
// because a prize may already have been handed over.
export async function prizesFollow(classIds) {
  const st = ST();
  for (const k of [...new Set(classIds)].filter(k => k && isFinal(k))) {
    const changes = matchPrizes(P(), k, rowsFor(k), C().prizeSkip?.[k] || [], st.runs || []); if (!changes.length) continue;
    if (!(G.full() || G.can('prizes'))) { G.toast(`The winners in ${clsName(k)} changed after its results were final. Ask an organizer to check the prizes.`, null, 12000); continue; }
    const line = ch => { const p = P().find(x => x.id === ch.id), who = w => w?.tie ? 'a tie to settle' : w ? G.dn(w) : 'nobody'; return `${ord(p.award.place)}, ${p.title}: ${who(p.winner)} \u2192 ${who(ch.winner)}`; };
    if (await ask({title: 'Update the prizes?', message: `Results for ${clsName(k)} are already final, and this changes who wins:\n${changes.map(line).join('\n')}`, input: false, ok: 'Update prizes', cancel: 'Leave them'}) === null || ST() !== st) continue;
    await writeChanges(changes); G.audit?.('prizes-' + k, 'results-final', null, {classId: k}, 'Score changed after the results were final'); G.toast('Prizes updated.');
  }
}
// A dialog to pick a driver (from this class's results, or any registered driver for special awards).
function pickDriver(title, options) {
  return new Promise(res => {
    const ov = document.createElement('div'); ov.className = 'modal';
    ov.innerHTML = `<div class="modalbox" style="max-width:460px"><h3 style="margin-top:0"></h3><label class="f">Winner</label><select id="pk_sel">${options.map((o, i) => `<option value="${i}">${esc(o.label)}</option>`).join('')}</select>
      <label class="f">Reason <span class="muted">(kept in the score change history)</span></label><input type="text" id="pk_why" placeholder="Winner left before prizes">
      <div id="pk_err" class="sub"></div><div class="row" style="margin-top:12px"><button class="btn" data-pk="no">Cancel</button><button class="btn pri" data-pk="ok">Set winner</button></div></div>`;
    ov.querySelector('h3').textContent = title; document.body.appendChild(ov);
    ov.addEventListener('click', e => { const b = e.target.closest('[data-pk]'); if (!b) return;
      if (b.dataset.pk === 'no') { ov.remove(); return res(null); }
      const why = $('#pk_why').value.trim(); if (!why) { $('#pk_err').textContent = 'Add a short reason.'; return; }
      const o = options[Number($('#pk_sel').value)]; ov.remove(); res({...o, why}); });
  });
}

async function click(t) {
  const a = t.dataset.pz, db = G.db(), cid = ST().cid, k = t.dataset.k, pl = Number(t.dataset.pl);
  if (a === 'add') return editor({award: {type: 'place', classId: k, place: pl}, kind: pl === 1 ? 'trophy' : 'product'});
  if (a === 'addbis') return editor({award: {type: 'bis', scale: t.dataset.s}, kind: 'trophy'});
  if (a === 'addsp') return editor({award: {type: 'special', title: t.dataset.t}, kind: 'trophy'});
  if (a === 'edit') { const p = P().find(x => x.id === t.dataset.id); if (p) editor(p); return; }
  if (a === 'nudge') {
    if (G.demo?.()) { await db.set('contests/' + cid, {nudges: {[t.dataset.s]: Date.now()}}); return G.toast('Demo: the sponsor would get one reminder email.'); }
    t.disabled = true;
    try { const r = await (await fetch('/api/sponsor-nudge', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid, sid: t.dataset.s, idToken: await G.idToken()})})).json();
      G.toast(r.sent ? `Reminder sent to ${r.sent} sponsor contact${r.sent === 1 ? '' : 's'}.` : (r.error || 'Nothing sent.')); }
    catch (x) { G.toast('Couldn\u2019t send the reminder: ' + x.message); t.disabled = false; }
    return; }
  if (a === 'mup' || a === 'mdn') return movePrize(t.dataset.id, a === 'mup' ? -1 : 1);
  if (a === 'tup' || a === 'tdn') { const tt = types(), i = Number(t.dataset.i), j = i + (a === 'tup' ? -1 : 1); [tt[i], tt[j]] = [tt[j], tt[i]]; await db.set('contests/' + cid, {prizeOrder: {types: tt}}); return; }
  if (a === 'tdefault') { await db.set('competitions/' + C().compId, {prizeOrder: {types: types()}}); await db.set('contests/' + cid, {prizeOrder: null}); G.toast('Saved as the competition default. New events use it.'); return; }
  if (a === 'tuse') { await db.set('contests/' + cid, {prizeOrder: null}); return; }
  if (a === 'seqclear') { await db.set('contests/' + cid, {prizeSeq: null}); return; }
  if (a === 'addcommon') return editor({award: {type: 'common'}, kind: t.dataset.kind || 'trophy'});
  const g = t.dataset.g && commons().find(x => x.id === t.dataset.g);
  if (a === 'cpedit' && g) return editor({...g, award: {type: 'common'}});
  if (a === 'cpsome' && g) return sponsorSome(g, {classes: C().classes || [], prizes: P, compId: C().compId, esc, db, cid, toast: m => G.toast(m)});
  if (a === 'ctall' && g) return setTicks(g, allTicks(g, true));
  if (a === 'ctnone' && g) return setTicks(g, allTicks(g, false));
  if (a === 'ctrow' && g) { const tk = tickCopy(g), full = tk[k]?.length === PLACES.length; tk[k] = full ? [] : [...PLACES]; return setTicks(g, tk); }
  if (a === 'ctcol' && g) { const tk = tickCopy(g), all = (C().classes || []).every(c => tk[c.id].includes(pl)); (C().classes || []).forEach(c => { tk[c.id] = all ? tk[c.id].filter(x => x !== pl) : [...new Set([...tk[c.id], pl])].sort(); }); return setTicks(g, tk); }
  if (a === 'relink') { const p = P().find(x => x.id === t.dataset.id), gg = commons().find(x => x.id === p?.common); if (!p || !gg) return G.toast('That common prize no longer exists.');
    await db.set(`contests/${cid}/prizes/${p.id}`, {linked: true, ownSponsor: false}); await syncCommon(db, cid, gg, C().classes || [], P().map(x => x.id === p.id ? {...x, linked: true, ownSponsor: false} : x), ST().costs || {}, winnerFor); G.toast('Re-linked to the common prize.'); return; }
  if (a === 'cancel') { $('#pzm')?.remove(); return; }
  if (a === 'save') return saveEditor();
  if (a === 'nophoto') { ED.photo = ''; $('#pz_img').hidden = true; t.hidden = true; return; }
  if (a === 'del' && ED.p.award?.type === 'common') { const n = P().filter(p => p.common === ED.p.id).length;
    if (await ask({title: 'Delete this common prize?', message: `"${ED.p.title}" and the ${n} class prize${n === 1 ? '' : 's'} made from it will be removed from this event.`, input: false, ok: 'Delete', danger: true}) === null) return;
    for (const p of P().filter(p => p.common === ED.p.id)) { await db.del(`contests/${cid}/prizes/${p.id}`); if (ST().costs?.[p.id] != null) await db.del(`contests/${cid}/prizeCosts/${p.id}`).catch(() => {}); }
    await db.del(`contests/${cid}/commonPrizes/${ED.p.id}`); $('#pzm')?.remove(); G.toast('Common prize deleted.'); return; }
  if (a === 'del' && ED.p.common) { const gg = commons().find(x => x.id === ED.p.common);
    if (gg) { if (await ask({title: 'Remove this prize?', message: `"${ED.p.title}" comes from a common prize. Removing it unticks ${clsName(ED.p.award.classId)} ${ord(ED.p.award.place)} there.`, input: false, ok: 'Remove', danger: true}) === null) return;
      const tk = tickCopy(gg); tk[ED.p.award.classId] = (tk[ED.p.award.classId] || []).filter(x => x !== Number(ED.p.award.place));
      await db.set(`contests/${cid}/commonPrizes/${gg.id}`, {ticks: null}); await db.set(`contests/${cid}/commonPrizes/${gg.id}`, {ticks: tk}); }
    await db.del(`contests/${cid}/prizes/${ED.p.id}`); $('#pzm')?.remove(); G.toast('Prize removed.'); return; }
  if (a === 'del') { if (await ask({title: 'Delete this prize?', message: `"${ED.p.title}" will be removed from this event.`, input: false, ok: 'Delete', danger: true}) === null) return; await db.del(`contests/${cid}/prizes/${ED.p.id}`); $('#pzm')?.remove(); G.toast('Prize deleted.'); return; }
  if (a === 'newspecial') { const title = (await ask({title: 'New special award', message: 'Name of the award:', placeholder: 'Hard luck award', ok: 'Next'}) || '').trim(); if (title) editor({award: {type: 'special', title: title.slice(0, 80)}, kind: 'trophy'}); return; }
  if (a === 'notify' || a === 'notifytest') {
    const body = {cid, classId: k || undefined, special: t.dataset.t || undefined, bis: t.dataset.b || undefined, test: a === 'notifytest'};
    const inScope = p => k ? p.award?.type === 'place' && p.award.classId === k : t.dataset.b ? p.award?.type === 'bis' && p.award.scale === t.dataset.b : p.award?.type === 'special' && p.award.title === t.dataset.t;
    if (a === 'notify') { const scope = P().filter(p => inScope(p) && p.winner?.uid);
      const fresh = scope.filter(p => !isTold(C(), p)); body.resend = !fresh.length;
      if (body.resend && await ask({title: 'Send again?', message: 'Every winner here has already been sent their message. Send it again to all of them?', input: false, ok: 'Send again'}) === null) return; }
    if (G.demo()) { if (a === 'notify') await db.set('contests/' + cid, {prizeNotified: Object.fromEntries(P().filter(p => p.winner?.uid && inScope(p)).map(p => [p.id, Date.now()])), prizeNotifiedTo: Object.fromEntries(P().filter(p => p.winner?.uid && inScope(p)).map(p => [p.id, winKey(p.winner)]))}); G.toast('Demo mode: nothing is actually sent.'); return; }
    t.disabled = true; G.toast(a === 'notify' ? 'Sending…' : 'Sending a test to you…');
    try { const r = await fetch('/api/prize-notify', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({...body, idToken: await G.idToken()})}), j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'status ' + r.status);
      G.toast(a === 'notifytest' ? (j.emailed ? 'Test sent to your email.' : j.error || 'No winner with an email to copy.') : `Sent to ${j.emailed} winner${j.emailed === 1 ? '' : 's'}${j.alerts ? `, ${j.alerts} phone alert${j.alerts === 1 ? '' : 's'}` : ''}.${j.error ? ' ' + j.error : ''}`);
    } catch (x) { G.toast('Could not send: ' + x.message); } finally { t.disabled = false; }
    return;
  }
  if (a === 'final') {
    const rows = rowsFor(k), of = l => (ST().runs || []).filter(r => r.classId === k && l.includes(r.state)).length, live = of(['called', 'running', 'judging']), left = (ST().runs || []).filter(r => r.classId === k && r.present && !r.left && (r.state || 'waiting') === 'waiting').length;
    if (!rows.length) return G.toast('No finished runs in this class yet.');
    if (!live && left && await ask({title: 'Not everyone has run', message: `${left} checked-in run${left > 1 ? 's' : ''} in this class ${left > 1 ? 'haven\u2019t' : 'hasn\u2019t'} happened yet. Mark the results final anyway?`, input: false, ok: 'Mark final'}) === null) return;
    if (live && await ask({title: 'Runs still going', message: `${live} run${live > 1 ? 's are' : ' is'} still in progress in this class. Mark the results final anyway?`, input: false, ok: 'Mark final'}) === null) return;
    await db.set('contests/' + cid, {prizeFinal: {[k]: Date.now()}});
    await rematch(k); G.audit?.('prizes-' + k, 'results-final', null, {classId: k}); G.toast('Results final. Prizes matched to the winners.'); return;
  }
  if (a === 'reopen') {
    if (await ask({title: 'Reopen results?', message: 'Prizes set automatically for this class will be cleared until you mark it final again. Winners set by hand stay.', input: false, ok: 'Reopen'}) === null) return;
    await db.set('contests/' + cid, {prizeFinal: {[k]: null}, prizeSkip: {[k]: []}});
    for (const p of P().filter(p => p.award?.type === 'place' && p.award.classId === k && p.winner?.source !== 'manual')) await db.set(`contests/${cid}/prizes/${p.id}`, {winner: null, handoff: 'pending'});
    return;
  }
  if (a === 'next') {
    const w = forPlace(k, pl)[0]?.winner; if (!w?.scoreId) return;
    const why = await ask({title: `Give ${ord(pl)} to the next place?`, message: `${G.dn(w)} gives up their prize. Everyone below moves up one prize spot. Reason:`, placeholder: 'Left before prizes', ok: 'Move everyone up'});
    if (why === null) return;
    const skip = [...new Set([...(C().prizeSkip?.[k] || []), w.scoreId])];
    for (const p of forPlace(k, pl).filter(p => p.winner?.source === 'manual')) await db.set(`contests/${cid}/prizes/${p.id}`, {winner: null});
    await db.set('contests/' + cid, {prizeSkip: {[k]: skip}});
    const prizes = P().map(p => p.award?.classId === k && Number(p.award?.place) === pl && p.winner?.source === 'manual' ? {...p, winner: null} : p);
    await writeChanges(matchPrizes(prizes, k, rowsFor(k), skip, ST().runs || []));
    G.audit?.('prizes-' + k, 'prize-moved-up', {place: pl, display: w.display}, {reason: why || ''}); G.toast('Prizes moved up one spot.'); return;
  }
  if (a === 'change' || a === 'pick') {
    let o;
    if (a === 'pick') { const r = rowsFor(k).find(x => x.id === t.dataset.s); o = r && {row: r, why: 'Tie settled by staff'}; }
    else o = await pickDriver(`${ord(pl)} place winner`, rowsFor(k).map(r => ({row: r, label: `${r.rank}. ${G.dn(r)} — ${r.total} pts`})));
    if (!o) return;
    const runs = ST().runs || [], w = {scoreId: o.row.id, uid: runs.find(x => x.id === o.row.id)?.uid || '', display: o.row.display || '', carNumber: o.row.carNumber || '', source: 'manual', at: Date.now(), reason: o.why};
    for (const p of forPlace(k, pl)) await db.set(`contests/${cid}/prizes/${p.id}`, {winner: w, handoff: 'pending'});
    G.audit?.('prizes-' + k, 'prize-winner-set', null, {place: pl, display: w.display, reason: o.why}); return;
  }
  if (a === 'spwin') {
    const ents = (ST().entries || []).filter(e => !e.withdrawn).sort((x, y) => String(x.name).localeCompare(String(y.name)));
    const o = await pickDriver(t.dataset.t, ents.map(e => ({e, label: (e.carNumber ? '#' + e.carNumber + ' ' : '') + e.name})));
    if (!o) return;
    const w = {uid: o.e.id, display: o.e.name || '', carNumber: o.e.carNumber || '', source: 'manual', at: Date.now(), reason: o.why};
    for (const p of P().filter(p => p.award?.type === 'special' && p.award.title === t.dataset.t)) await db.set(`contests/${cid}/prizes/${p.id}`, {winner: w, handoff: 'pending'});
    return;
  }
}
async function change(t) {
  const a = t.dataset.pzc, db = G.db(), cid = ST().cid;
  if (a === 'tick' || a === 'newcls') { const g = commons().find(x => x.id === t.dataset.g); if (!g) return;
    if (a === 'newcls') { await db.set(`contests/${cid}/commonPrizes/${g.id}`, {newClasses: t.checked}); return; }
    const tk = tickCopy(g), k = t.dataset.k, pl = Number(t.dataset.pl); tk[k] = t.checked ? [...new Set([...tk[k], pl])].sort() : tk[k].filter(x => x !== pl); return setTicks(g, tk); }
  if (a === 'showval') { await db.set('contests/' + cid, {prizeShowValue: t.checked}); return; }
  if (a === 'handoff') { const p = P().find(x => x.id === t.dataset.id), extra = G.full && !G.full() ? {} : await stockOnHandoff(p, t.value); await db.set(`contests/${cid}/prizes/${t.dataset.id}`, {handoff: t.value, handoffAt: Date.now(), ...extra}); return; }
  if (a === 'received') { const p = P().find(x => x.id === t.dataset.id); await db.set(`contests/${cid}/prizes/${t.dataset.id}`, {make: {...(p?.make || {}), received: t.checked ? {at: Date.now(), by: publicName()} : null}}); return; }
  if (a === 'make') { const p = P().find(x => x.id === t.dataset.id); await db.set(`contests/${cid}/prizes/${t.dataset.id}`, {make: {...(p?.make || {}), status: t.value, at: Date.now(), who: publicName(), whoUid: G.user?.()?.uid || ''}}); return; }
  if (a === 'tracking') { await db.set(`contests/${cid}/prizes/${t.dataset.id}`, {tracking: t.value.trim().slice(0, 80)}); return; }
}
