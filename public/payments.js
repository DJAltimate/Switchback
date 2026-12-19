// Entry fees collected at check-in.
//  Event: fees {cash, paypal, zelle, venmo, cashapp: true|false} = the ways this event takes money;
//    payTo {uid, name} = whose payment codes to show at the check-in table.
//  payinfo/{uid} = {paypal|zelle|venmo|cashapp: {handle, qr}}: an organizer's payment codes, kept in their My garage
//    and readable by anyone signed in (they're what the organizer shows people to pay them).
//  Entry: payments [{method, amount, at, by}]. Recording a payment also ticks Paid on all of that driver's entries.
import {ask} from './lib/ask.js';
let G = {};
const $ = s => document.querySelector(s);
const esc = s => G.esc(s);
export const PAY = [['cash', 'Cash'], ['paypal', 'PayPal'], ['zelle', 'Zelle'], ['venmo', 'Venmo'], ['cashapp', 'Cash App']];
export const payName = m => (PAY.find(x => x[0] === m) || [, m])[1];
const HINT = {paypal: 'PayPal.me link or email', zelle: 'Phone number or email', venmo: '@username', cashapp: '$cashtag'};
export const methodsOf = c => PAY.map(x => x[0]).filter(m => c?.fees?.[m]);
const money = n => '$' + (Math.round(Number(n) * 100) / 100).toLocaleString('en-US');
const INFO = new Map();
// Payment codes are fetched once and kept; a read that doesn't answer in 4 s (an iPhone can leave the connection
// stalled after the screen locks) gives up rather than leaving the screen waiting.
async function infoOf(uid) {
  if (!uid) return null;
  if (INFO.has(uid)) return INFO.get(uid);
  let d = null;
  try { d = await Promise.race([G.db().get('payinfo/' + uid), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 4000))]); } catch (e) { if (e.message === 'slow') return undefined; }
  INFO.set(uid, d || {}); return INFO.get(uid);
}
const collector = () => G.ST().c?.payTo?.uid || G.user()?.uid;
export function initPay(deps) {
  G = deps;
  document.addEventListener('click', e => { const t = e.target.closest('[data-py]'); if (t && !t.matches('select,input')) click(t).catch(x => G.toast('Could not save: ' + (x?.message || x))); });
  // Split: typing the first amount fills in the rest; choices are remembered if the list redraws.
  document.addEventListener('input', e => { const dn = e.target.closest('[data-pyd]'); if (dn) { DON[dn.dataset.pyd] = {...(DON[dn.dataset.pyd] || {open: true}), amount: dn.value}; return; }
    const t = e.target.closest('[data-pya],[data-pys]'); if (!t) return; const id = t.dataset.id, sel = SEL[id] = SEL[id] || {split: true};
    if (t.dataset.pys) sel['m' + t.dataset.pys] = t.value;
    if (t.dataset.pya) { sel['a' + t.dataset.pya] = t.value;
      if (t.dataset.pya === '1') { const en = G.ST().entries?.find(x => x.id === id), other = document.querySelector(`[data-pya="2"][data-id="${CSS.escape(id)}"]`);
        if (en && other) { other.value = sel.a2 = Math.max(0, Math.round((owedOf(en) - (Number(t.value) || 0)) * 100) / 100); } } } });
}

// ---------- check-in ----------
// Tap how they paid (the button stays lit), then "Mark paid". Split shows two rows with amounts. Nothing is saved
// until Mark paid. Non-cash methods have a Show code button that opens the organizer's code at once.
const SEL = {};   // entry id -> {method, split}
export function payCheckinHTML(e) {
  if (!e.present) return '';
  infoOf(collector());   // fetch the codes ahead, so Show code opens instantly
  return `<div class="paywrap" id="pay-${esc(e.id)}">${payInner(e, owedOf(e))}</div>`;
}
function payInner(e, bal) {
  const c = G.ST().c, ms = methodsOf(c);
  const paid = (e.payments || []).filter(p => Number(p.amount) > 0), paidSlots = G.slotsFor(e).filter(s => !s.free && s.run.paid);
  const undo = `<button class="btn sm" data-py="clear" data-id="${esc(e.id)}">Undo payment</button>`;
  const done = paid.length ? `<div class="paydone"><b>Paid:</b> ${paid.map(p => `${money(p.amount)} ${esc(payName(p.method))}`).join(' + ')} ${undo}</div>`
    : paidSlots.length ? `<div class="paydone"><b>Paid</b> <span class="sub">(how wasn\u2019t recorded)</span> ${undo}</div>` : '';
  if (!ms.length) return bal ? `<div class="sub">To record how people pay (cash, Venmo\u2026), tick the payment methods in Setup \u2192 Check-in and entry fees.</div>` : done;
  if (!bal) return done + donHTML(e, ms);
  const sel = SEL[e.id] || {}, id = esc(e.id);
  const btn = (m, l, on, act) => `<button class="btn sm paym ${on ? 'on' : ''}" aria-pressed="${on}" data-py="${act}" data-m="${m}" data-id="${id}">${on ? '\u2713 ' : ''}${esc(l)}</button>`;
  let step = '';
  if (sel.split) {
    const row = i => `<div class="row wrap payrow"><select data-pys="${i}" data-id="${id}">${ms.map(x => `<option value="${x}" ${x === (sel['m' + i] || ms[i - 1] || ms[0]) ? 'selected' : ''}>${esc(payName(x))}</option>`).join('')}</select>
      <input type="number" min="0" step="0.01" inputmode="decimal" class="ppnum" data-pya="${i}" data-id="${id}" value="${sel['a' + i] ?? (i === 2 ? bal : '')}" placeholder="$">
      <button class="btn sm" data-py="code" data-i="${i}" data-id="${id}">Show code</button></div>`;
    step = `<div class="paystep">${row(1)}${row(2)}<div class="sub bad" id="payerr-${id}"></div><button class="btn pri" data-py="savesplit" data-id="${id}">Mark paid</button></div>`;
  } else if (sel.method) {
    step = `<div class="paystep"><button class="btn pri" data-py="save1" data-id="${id}">Mark paid ${money(bal)} by ${esc(payName(sel.method))}</button>${sel.method !== 'cash' ? ` <button class="btn" data-py="code" data-m="${sel.method}" data-id="${id}">Show ${esc(payName(sel.method))} code</button>` : ''}</div>`;
  }
  return `${done}<div class="paybox"><b>Collect ${money(bal)}.</b> Payment method?</div><div class="paybox">${ms.map(m => btn(m, payName(m), !sel.split && sel.method === m, 'pick')).join('')}${ms.length > 1 ? btn('', 'Split between two', !!sel.split, 'split') : ''}</div>${step}${donHTML(e, ms)}`;
}
// Donations: extra money on top of entry fees, kept apart from them (entry.donations).
const DON = {};   // entry id -> {open, method, amount}
function donHTML(e, ms) {
  const id = esc(e.id), d = DON[e.id] || {}, list = e.donations || [];
  const shown = list.length ? `<div class="paydone"><b>Donation${list.length > 1 ? 's' : ''}:</b> ${list.map((x, i) => `${money(x.amount)} ${esc(payName(x.method))} <button class="btn sm" data-py="donrm" data-i="${i}" data-id="${id}" aria-label="Remove this donation">\u2715</button>`).join(' ')}</div>` : '';
  if (!d.open) return shown + `<div class="paybox"><button class="btn sm" data-py="donopen" data-id="${id}">+ Donation</button></div>`;
  return shown + `<div class="paystep"><b>Donation</b><div class="row wrap payrow"><input type="number" min="0" step="0.01" inputmode="decimal" class="ppnum" data-pyd="${id}" value="${esc(d.amount || '')}" placeholder="$ amount">
    ${ms.map(m => `<button class="btn sm paym ${d.method === m ? 'on' : ''}" aria-pressed="${d.method === m}" data-py="donm" data-m="${m}" data-id="${id}">${d.method === m ? '\u2713 ' : ''}${esc(payName(m))}</button>`).join('')}</div>
    <div class="row"><button class="btn pri" data-py="donsave" data-id="${id}">Add donation</button>${d.method && d.method !== 'cash' ? `<button class="btn" data-py="code" data-m="${d.method}" data-don="1" data-id="${id}">Show ${esc(payName(d.method))} code</button>` : ''}<button class="btn" data-py="donx" data-id="${id}">Cancel</button></div><div class="sub bad" id="donerr-${id}"></div></div>`;
}
// What's still owed. Once payments are recorded, it's the entry fees minus what was paid, so a driver can't be
// charged twice (even if a Paid box was unticked by hand). Before that, it's the fees of entries not marked Paid.
const r2 = n => Math.round(n * 100) / 100;
const feesOf = e => G.slotsFor(e).filter(s => !s.free).reduce((a, s) => a + s.fee, 0);
const paidOf = e => (e.payments || []).reduce((a, p) => a + (Number(p.amount) || 0), 0);
export const owedOf = e => (e.payments || []).length ? Math.max(0, r2(feesOf(e) - paidOf(e))) : G.slotsFor(e).filter(s => !s.free && !s.run.paid).reduce((a, s) => a + s.fee, 0);
const donOf = e => (e.donations || []).reduce((a, d) => a + (Number(d.amount) || 0), 0);
function redraw(e) { const el = document.getElementById('pay-' + e.id); if (el) el.innerHTML = payInner(e, owedOf(e)); }
async function record(e, list) {
  const by = G.user()?.email || '', at = Date.now(), owed = owedOf(e), sum = list.reduce((a, p) => a + (Number(p.amount) || 0), 0);
  if (owed <= 0) { G.toast(`${e.name} is already paid in full. For extra money, use Donation.`); delete SEL[e.id]; return redraw(e); }
  if (sum > owed + 0.009) { G.toast(`That's more than the ${money(owed)} owed. For extra money, use Donation.`); return; }
  delete SEL[e.id];
  await G.db().set(`contests/${G.ST().cid}/entries/${e.id}`, {payments: [...(e.payments || []), ...list.map(p => ({method: p.method, amount: Math.round(Number(p.amount) * 100) / 100, at, by}))]});
  for (const s of G.slotsFor(e).filter(s => !s.free && !s.run.paid)) await G.patchRun(e, s, {paid: true});
  G.toast(`${e.name}: paid ${list.map(p => `${money(p.amount)} ${payName(p.method)}`).join(' + ')}.`);
  G.log?.('pay', `${e.name} paid ${list.map(p => `${money(p.amount)} ${payName(p.method)}`).join(' + ')}`);
}
// The organizer's code for one method, big enough to scan from across the table. Opens at once; fills in when loaded.
function codeHTML(info, m, amount) {
  if (info === undefined) return `<p class="note">Couldn\u2019t load the code (slow connection). Close this and tap Show code again.</p>`;
  const x = info?.[m] || {};
  if (!x.qr && !x.handle) return `<p class="note">No ${esc(payName(m))} code saved yet. ${G.ST().c.payTo?.uid === G.user()?.uid || !G.ST().c.payTo ? 'Add it in <a href="#/me">My garage</a> \u2192 Payment codes.' : `Ask ${esc(G.ST().c.payTo.name || 'the organizer')} to add it in My garage.`}</p>`;
  return `<div class="paycode">${x.qr ? `<img src="${esc(x.qr)}" alt="${esc(payName(m))} code">` : ''}${x.handle ? `<div class="payhandle">${esc(x.handle)}</div>` : ''}<div class="sub">Pay ${money(amount)} by ${esc(payName(m))}${G.ST().c.payTo?.name ? ' to ' + esc(G.ST().c.payTo.name) : ''}</div></div>`;
}
async function showCode(e, m, amount) {
  modal(`<h3 style="margin-top:0">${esc(e.name)}: ${money(amount)} by ${esc(payName(m))}</h3><div id="pycode"><p class="muted">Loading the code\u2026</p></div><div class="row" style="margin-top:12px"><button class="btn pri" data-py="x">Done</button></div>`);
  const info = await infoOf(collector()), el = document.getElementById('pycode'); if (el) el.innerHTML = codeHTML(info, m, amount);
}
function modal(html) { $('#pym')?.remove(); const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'pym'; ov.innerHTML = `<div class="modalbox" style="max-width:460px">${html}</div>`; document.body.appendChild(ov); }

// ---------- My garage: payment codes (organizers) ----------
export function payCodesHTML() {
  return `<h2>Payment codes</h2><p class="sub">For events you run: these show at the check-in table when someone pays by PayPal, Zelle, Venmo or Cash App. Anyone signed in to Switchback can see them, the same as showing your code at the table.</p><div id="paycodes"><p class="muted">Loading\u2026</p></div>`;
}
let PC = null;
export async function renderPayCodes(uid) {
  const el = $('#paycodes'); if (!el) return;
  INFO.delete(uid); const info = await infoOf(uid); PC = {uid, info: JSON.parse(JSON.stringify(info || {}))};
  el.innerHTML = PAY.filter(x => x[0] !== 'cash').map(([m, l]) => { const x = PC.info[m] || {};
    return `<div class="card paycard"><b>${l}</b><div class="row wrap" style="align-items:center"><input class="grow" data-pyh="${m}" maxlength="80" placeholder="${esc(HINT[m])}" value="${esc(x.handle || '')}">
      ${x.qr ? `<img class="pzthumb" src="${esc(x.qr)}" alt="${l} code"><button class="btn sm" data-py="qrdel" data-m="${m}">Remove picture</button>` : ''}<label class="btn sm">${x.qr ? 'Change' : 'Add'} QR picture<input type="file" accept="image/*" data-pyf="${m}" hidden></label></div></div>`; }).join('')
    + '<button class="btn pri" data-py="codesave">Save payment codes</button>';
  el.querySelectorAll('[data-pyf]').forEach(inp => inp.addEventListener('change', async ev => { const f = ev.target.files?.[0]; if (!f) return;
    try { PC.info[inp.dataset.pyf] = {...(PC.info[inp.dataset.pyf] || {}), qr: await G.shrink(f, 600, 'image/png')}; await saveCodes(); } catch (x) { G.toast(x.message); } }));
}
async function saveCodes() {
  document.querySelectorAll('[data-pyh]').forEach(i => { PC.info[i.dataset.pyh] = {...(PC.info[i.dataset.pyh] || {}), handle: i.value.trim().slice(0, 80)}; });
  const out = {}; PAY.forEach(([m]) => { const x = PC.info[m]; if (m !== 'cash' && (x?.handle || x?.qr)) out[m] = {handle: x.handle || '', qr: x.qr || ''}; });
  await G.db().set('payinfo/' + PC.uid, out, false); INFO.set(PC.uid, out); G.toast('Payment codes saved.'); renderPayCodes(PC.uid);
}

async function click(t) {
  const a = t.dataset.py, e = t.dataset.id && G.ST().entries?.find(x => x.id === t.dataset.id);
  if (a === 'x') { $('#pym')?.remove(); return; }
  if (a === 'donopen' && e) { DON[e.id] = {open: true}; return redraw(e); }
  if (a === 'donx' && e) { delete DON[e.id]; return redraw(e); }
  if (a === 'donm' && e) { DON[e.id] = {...(DON[e.id] || {open: true}), method: t.dataset.m}; return redraw(e); }
  if (a === 'donsave' && e) {
    const d = DON[e.id] || {}, amt = r2(Number(d.amount) || 0), err = document.getElementById('donerr-' + e.id);
    if (!(amt > 0)) { if (err) err.textContent = 'Enter the donation amount.'; return; }
    if (!d.method) { if (err) err.textContent = 'Tap how they gave it.'; return; }
    delete DON[e.id];
    await G.db().set(`contests/${G.ST().cid}/entries/${e.id}`, {donations: [...(e.donations || []), {amount: amt, method: d.method, at: Date.now(), by: G.user()?.email || ''}]});
    G.toast(`Thank you! ${money(amt)} donation from ${e.name} recorded.`); return;
  }
  if (a === 'donrm' && e) {
    const x = (e.donations || [])[Number(t.dataset.i)]; if (!x) return;
    if (await ask({title: 'Remove donation?', message: `Remove ${e.name}\u2019s ${money(x.amount)} ${payName(x.method)} donation?`, input: false, ok: 'Remove', cancel: 'Keep it', danger: true}) === null) return;
    await G.db().set(`contests/${G.ST().cid}/entries/${e.id}`, {donations: (e.donations || []).filter((_, i) => i !== Number(t.dataset.i))}); return;
  }
  if (a === 'pick' && e) { SEL[e.id] = {method: t.dataset.m}; return redraw(e); }
  if (a === 'split' && e) { SEL[e.id] = SEL[e.id]?.split ? {} : {split: true}; return redraw(e); }
  if (a === 'save1' && e) { const m = SEL[e.id]?.method; if (m) return record(e, [{method: m, amount: owedOf(e)}]); return; }
  if (a === 'code' && e) {
    if (t.dataset.m) return showCode(e, t.dataset.m, t.dataset.don ? (Number(DON[e.id]?.amount) || 0) : owedOf(e));
    const i = t.dataset.i, m = document.querySelector(`[data-pys="${i}"][data-id="${CSS.escape(e.id)}"]`)?.value, amt = Number(document.querySelector(`[data-pya="${i}"][data-id="${CSS.escape(e.id)}"]`)?.value) || 0;
    if (m === 'cash') return G.toast('Cash: nothing to show.');
    return showCode(e, m, amt);
  }
  if (a === 'savesplit' && e) {
    const bal = owedOf(e), q = (k, i) => document.querySelector(`[data-py${k}="${i}"][data-id="${CSS.escape(e.id)}"]`);
    const l = [1, 2].map(i => ({method: q('s', i).value, amount: Number(q('a', i).value) || 0})).filter(x => x.amount > 0), sum = l.reduce((s, x) => s + x.amount, 0);
    const err = document.getElementById('payerr-' + e.id);
    if (Math.abs(sum - bal) > 0.009) { if (err) err.innerHTML = `The two amounts add up to ${money(sum)}, but ${money(bal)} is owed.<br>Check their free entries, or adjust \u201cAdd/Remove Classes\u201d if their total number of entries has changed.`; return; }
    return record(e, l);
  }
  if (a === 'clear' && e) {
    if (await ask({title: 'Undo payment?', message: `Are you sure you want to undo ${e.name}\u2019s payment? Their entries go back to unpaid.`, input: false, ok: 'Undo payment', cancel: 'Keep it', danger: true}) === null) return;
    await G.db().set(`contests/${G.ST().cid}/entries/${e.id}`, {payments: null});
    for (const s of G.slotsFor(e).filter(s => !s.free && s.run.paid)) await G.patchRun(e, s, {paid: false});
    G.toast(`${e.name}\u2019s payment was undone.`); G.log?.('undopay', `Undid ${e.name}\u2019s payment`);
    return;
  }
  if (a === 'codesave') return saveCodes();
  if (a === 'qrdel') { PC.info[t.dataset.m] = {...(PC.info[t.dataset.m] || {}), qr: ''}; return saveCodes(); }
  if (a === 'payme') { G.setPayTo(); return; }
}
// Totals by method, for the dashboard.
export function byMethod(entries) {
  const t = {}; (entries || []).forEach(e => (e.payments || []).forEach(p => { t[p.method] = (t[p.method] || 0) + (Number(p.amount) || 0); }));
  const don = (entries || []).reduce((a, e) => a + donOf(e), 0);
  return [...PAY.filter(([m]) => t[m]).map(([m, l]) => `${l} ${money(t[m])}`), don ? `donations ${money(don)}` : ''].filter(Boolean).join(' \u00b7 ');
}
