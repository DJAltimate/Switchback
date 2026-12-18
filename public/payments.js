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
async function infoOf(uid) {
  if (!uid) return null;
  if (!INFO.has(uid)) { let d = null; try { d = await G.db().get('payinfo/' + uid); } catch (e) {} INFO.set(uid, d || {}); }
  return INFO.get(uid);
}
export function initPay(deps) {
  G = deps;
  document.addEventListener('click', e => { const t = e.target.closest('[data-py]'); if (t) click(t).catch(x => G.toast('Could not save: ' + (x?.message || x))); });
}

// ---------- check-in ----------
export function payCheckinHTML(e, bal) {
  const c = G.ST().c, ms = methodsOf(c); if (!e.present) return '';
  const paid = (e.payments || []).filter(p => Number(p.amount) > 0), paidSlots = G.slotsFor(e).filter(s => !s.free && s.run.paid);
  const undo = `<button class="btn sm" data-py="clear" data-id="${esc(e.id)}">Undo payment</button>`;
  // Paid with the method recorded; or paid before methods were tracked (the Paid boxes were ticked), which can be undone too.
  const done = paid.length ? `<div class="paydone"><b>Paid:</b> ${paid.map(p => `${money(p.amount)} ${esc(payName(p.method))}`).join(' + ')} ${undo}</div>`
    : paidSlots.length ? `<div class="paydone"><b>Paid</b> <span class="sub">(how wasn\u2019t recorded)</span> ${undo}</div>` : '';
  if (!ms.length) return bal ? `<div class="sub">To record how people pay (cash, Venmo\u2026), tick the payment methods in Setup \u2192 Check-in and entry fees.</div>` : done;
  if (!bal) return done;
  return `${done}<div class="paybox"><b>Collect ${money(bal)}:</b> ${ms.map(m => `<button class="btn sm ${m === 'cash' ? '' : 'pri'}" data-py="pick" data-m="${m}" data-id="${esc(e.id)}">${esc(payName(m))}</button>`).join('')}${ms.length > 1 ? `<button class="btn sm" data-py="split" data-id="${esc(e.id)}">Split between two</button>` : ''}</div>`;
}
const owedOf = e => G.slotsFor(e).filter(s => !s.free && !s.run.paid).reduce((a, s) => a + s.fee, 0);
async function record(e, list) {
  const by = G.user()?.email || '', at = Date.now();
  await G.db().set(`contests/${G.ST().cid}/entries/${e.id}`, {payments: [...(e.payments || []), ...list.map(p => ({method: p.method, amount: Math.round(Number(p.amount) * 100) / 100, at, by}))]});
  for (const s of G.slotsFor(e).filter(s => !s.free && !s.run.paid)) await G.patchRun(e, s, {paid: true});
  G.toast(`${e.name}: paid ${list.map(p => `${money(p.amount)} ${payName(p.method)}`).join(' + ')}.`);
}
// The organizer's code for one method, big enough to scan from across the table.
function codeHTML(info, m, amount) {
  const x = info?.[m] || {};
  if (!x.qr && !x.handle) return `<p class="note">No ${esc(payName(m))} code saved yet. ${G.ST().c.payTo?.uid === G.user()?.uid || !G.ST().c.payTo ? 'Add it in <a href="#/me">My garage</a> \u2192 Payment codes.' : `Ask ${esc(G.ST().c.payTo.name || 'the organizer')} to add it in My garage.`}</p>`;
  return `<div class="paycode">${x.qr ? `<img src="${esc(x.qr)}" alt="${esc(payName(m))} code">` : ''}${x.handle ? `<div class="payhandle">${esc(x.handle)}</div>` : ''}<div class="sub">Pay ${money(amount)} by ${esc(payName(m))}${G.ST().c.payTo?.name ? ' to ' + esc(G.ST().c.payTo.name) : ''}</div></div>`;
}
let PD = null;
async function pickDialog(e, m) {
  const bal = owedOf(e);
  if (m === 'cash') return record(e, [{method: 'cash', amount: bal}]);
  const info = await infoOf(G.ST().c.payTo?.uid || G.user()?.uid);
  PD = {e, list: [{method: m, amount: bal}]};
  modal(`<h3 style="margin-top:0">${esc(e.name)}: ${money(bal)} by ${esc(payName(m))}</h3>${codeHTML(info, m, bal)}
    <div class="row" style="margin-top:12px"><button class="btn pri" data-py="save">Mark paid ${money(bal)}</button><button class="btn" data-py="x">Cancel</button></div>`);
}
async function splitDialog(e) {
  const bal = owedOf(e), ms = methodsOf(G.ST().c), info = await infoOf(G.ST().c.payTo?.uid || G.user()?.uid);
  PD = {e, info, bal};
  const row = (i, m) => `<div class="row wrap" style="align-items:end"><label class="f2">Method<select id="ps_m${i}">${ms.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${esc(payName(x))}</option>`).join('')}</select></label><label class="f2">Amount<input type="number" id="ps_a${i}" min="0" step="0.01" inputmode="decimal"></label><button class="btn sm" data-py="show" data-i="${i}">Show code</button></div>`;
  modal(`<h3 style="margin-top:0">${esc(e.name)}: split ${money(bal)}</h3>${row(1, ms[0])}${row(2, ms[1] || ms[0])}<div id="ps_code"></div><div id="ps_err" class="sub bad"></div>
    <div class="row" style="margin-top:12px"><button class="btn pri" data-py="ssave">Mark paid</button><button class="btn" data-py="x">Cancel</button></div>`);
  $('#ps_a1').value = ''; $('#ps_a2').value = bal;
  $('#ps_a1').addEventListener('input', () => { const a = Number($('#ps_a1').value) || 0; $('#ps_a2').value = Math.max(0, Math.round((bal - a) * 100) / 100); });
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
  if (a === 'pick' && e) return pickDialog(e, t.dataset.m);
  if (a === 'split' && e) return splitDialog(e);
  if (a === 'save') { $('#pym')?.remove(); return record(PD.e, PD.list); }
  if (a === 'show') { const m = $('#ps_m' + t.dataset.i).value, amt = Number($('#ps_a' + t.dataset.i).value) || 0; $('#ps_code').innerHTML = m === 'cash' ? '<p class="note">Cash: nothing to show.</p>' : codeHTML(PD.info, m, amt); return; }
  if (a === 'ssave') {
    const l = [1, 2].map(i => ({method: $('#ps_m' + i).value, amount: Number($('#ps_a' + i).value) || 0})).filter(x => x.amount > 0), sum = l.reduce((s, x) => s + x.amount, 0);
    if (Math.abs(sum - PD.bal) > 0.009) { $('#ps_err').textContent = `The two amounts add up to ${money(sum)}, but ${money(PD.bal)} is owed.`; return; }
    $('#pym')?.remove(); return record(PD.e, l);
  }
  if (a === 'clear' && e) {
    if (await ask({title: 'Undo payment?', message: `Are you sure you want to undo ${e.name}\u2019s payment? Their entries go back to unpaid.`, input: false, ok: 'Undo payment', cancel: 'Keep it', danger: true}) === null) return;
    await G.db().set(`contests/${G.ST().cid}/entries/${e.id}`, {payments: null});
    for (const s of G.slotsFor(e).filter(s => !s.free && s.run.paid)) await G.patchRun(e, s, {paid: false});
    G.toast(`${e.name}\u2019s payment was undone.`);
    return;
  }
  if (a === 'codesave') return saveCodes();
  if (a === 'qrdel') { PC.info[t.dataset.m] = {...(PC.info[t.dataset.m] || {}), qr: ''}; return saveCodes(); }
  if (a === 'payme') { G.setPayTo(); return; }
}
// Totals by method, for the dashboard.
export function byMethod(entries) {
  const t = {}; (entries || []).forEach(e => (e.payments || []).forEach(p => { t[p.method] = (t[p.method] || 0) + (Number(p.amount) || 0); }));
  return PAY.filter(([m]) => t[m]).map(([m, l]) => `${l} ${money(t[m])}`).join(' \u00b7 ');
}
