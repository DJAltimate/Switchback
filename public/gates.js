// Gate-by-gate scoring on the judge's card: the strip of gates, the big button for the gate the driver is on, the finish,
// and the gate rows on the compare and score-edit screens. The rules are in lib/gates.js.
// The judge's card (J in app.js) holds: gates (the string), fin (the driver crossed the finish), gsel (the gate a judge
// opened to fix, or 'F'; null = the gate the driver is on). J.gates is undefined on a run scored without gates.
import {currentGate, gateDiffs, gateLine, clearedButton, skipButton, touchButton, gateCounts} from './lib/gates.js';
let G = {};
export function initGates(g) { G = g; }
const WORD = {c: 'cleared', t: 'touched', s: 'skipped', '.': 'not reached'}, SMALL = {c: '<small>\u2713</small>', t: '<small>touch</small>', s: '<small>skip</small>', '.': ''};
export const isGateButton = (buttons, b) => [clearedButton(buttons)?.id, touchButton(buttons)?.id, skipButton(buttons)?.id].includes(b.id);
export const gateAt = J => J.gsel != null && J.gsel !== 'F' ? J.gsel : currentGate(J.gates);
// The gate number a penalty tapped now belongs to; undefined once the driver is past the last gate.
export const tapGate = J => { if (J.gates == null || (J.fin && J.gsel == null)) return undefined; const i = gateAt(J); return i < J.gates.length ? i + 1 : undefined; };

const chips = J => { const at = currentGate(J.gates), n = J.gates.length;
  const chip = (i, cls, txt, label) => `<button class="gchip ${cls}" id="gc_${i}" data-a="gsel" data-i="${i}" aria-pressed="${J.gsel === i}" aria-label="${label}">${txt}</button>`;
  return [...J.gates].map((v, i) => chip(i, `${v === '.' ? '' : v} ${!J.fin && at === i ? 'now' : ''} ${J.gsel === i ? 'sel' : ''}`, (i + 1) + SMALL[v], `Gate ${i + 1}, ${WORD[v]}`)).join('')
    + chip('F', `end ${J.fin ? 'c' : at === n ? 'now' : ''} ${J.gsel === 'F' ? 'sel' : ''}`, 'F', J.fin ? 'Finished' : 'Finish'); };
function action(J, clock, touch) {
  const n = J.gates.length, at = currentGate(J.gates), i = J.gsel, btn = (a, v, k, cls, txt) => `<button class="btn ${cls}" data-a="${a}" data-v="${v}" data-i="${k}">${txt}</button>`;
  const back = `<button class="btn gback" data-a="gsel" data-i="${i}" aria-label="Back">\u2715</button>`, left = [...J.gates].filter(v => v === '.').length;
  const finish = btn('gfin', '', '', 'ok gmain', left ? `Finish line: ${left} skipped` : clock ? 'Finish line: stop timer' : 'Course run is over');
  if (i === 'F') return J.fin ? btn('gunfin', '', '', 'gmain', clock ? 'Not finished: restart timer' : 'Not finished yet') + back : finish + back;
  if (i != null) { const v = J.gates[i], o = (k, txt) => btn('gmark', k, i, v === k ? 'pri gmain' : 'gmain', txt);
    // Only the latest gate can go back to blank: an earlier one was passed, so it's either cleared or skipped.
    return o('s', 'Skipped') + (touch ? o('t', 'Touched') : '') + o('c', 'Cleared') + (v !== '.' && i === at - 1 && !J.fin ? o('.', 'Not yet') : '') + back; }
  if (J.fin) return '';
  return at < n ? btn('gmark', 's', at, 'gskip', 'Skipped') + (touch ? btn('gmark', 't', at, 'gskip gtouch', 'Gate touch') : '') + btn('gmark', 'c', at, 'ok gmain', `Gate ${at + 1} cleared`) : finish;
}
const where = J => J.gsel === 'F' ? 'Finish' : J.gsel != null ? `Gate ${J.gsel + 1}: penalties count here` : J.fin ? 'Finished. Bonus still counts.' : currentGate(J.gates) < J.gates.length ? `Other penalties count at gate ${currentGate(J.gates) + 1}` : 'All gates done';
export const gateBarHTML = (J, clock, buttons) => `<div class="gstrip" role="group" aria-label="Gates">${chips(J)}</div><div class="gpn"><span>${where(J)}</span><span class="pc" id="gpn"></span></div>${(a => a ? `<div class="gact ${J.gsel != null ? 'fix' : ''}">${a}</div>` : '')(action(J, clock, !!touchButton(buttons)))}`;

// Keeps the gate in play in view when the strip is wider than the phone.
export function showGate(J) {
  const el = document.getElementById('gc_' + (J.gsel ?? (J.fin ? 'F' : currentGate(J.gates) < J.gates.length ? currentGate(J.gates) : 'F'))), box = el?.parentElement; if (!box) return;
  box.scrollLeft = el.offsetLeft - box.offsetLeft - (box.clientWidth - el.offsetWidth) / 2;
}
// The other judge's gates, beside mine while the run is on.
export function paintGatePartner(J, partner, card) {
  const el = document.getElementById('gpn'); if (!el) return;
  const g = card?.gates, bad = g ? gateDiffs(J.gates, g, true) : [];
  J.gates.split('').forEach((_, i) => document.getElementById('gc_' + i)?.classList.toggle('diff', bad.includes(i)));
  const at = g ? currentGate(g) : 0, same = g === J.gates && !!card.fin === !!J.fin;
  el.className = 'pc ' + (bad.length ? 'bad' : same ? 'ok' : '');
  el.textContent = !partner?.uid ? 'No partner yet' : !g ? `${partner.name}: waiting` : bad.length ? `${partner.name}: gate ${bad.map(i => i + 1).join(', ')} differs \u26a0` : `${partner.name}: ${card.fin ? 'finished' : at < g.length ? 'gate ' + (at + 1) : 'at the finish'}${same ? ' \u2713' : ''}`;
}
// Compare screen: only the gates the two cards disagree on, each with buttons to change mine.
export function gateCompareHTML(mine, card, locked, pname) {
  const bad = card ? gateDiffs(mine, card.gates) : [];
  return `<div class="cmpr gcl"><span>${G.esc(gateLine(mine))}</span>${!card ? '' : bad.length ? '<span class="badm">\u26a0</span>' : '<span class="okm">\u2713</span>'}</div>` + bad.map(i => `<div class="cmpr bad gcd"><span><b>Gate ${i + 1}</b> <span class="sub">${G.esc(pname)}: ${WORD[card.gates?.[i] || '.']}</span></span><span class="row">${[['c', 'Cleared'], ['t', 'Touched'], ['s', 'Skipped'], ['.', 'Not reached']].map(([v, t]) => `<button class="btn sm ${mine[i] === v ? 'pri' : ''}" data-a="gset" data-v="${v}" data-i="${i}" aria-pressed="${mine[i] === v}" ${locked ? 'disabled' : ''}>${t}</button>`).join('')}</span></div>`).join('');
}
// Score editing: tap a gate to go round cleared, touched, skipped, not reached. The two counts it decides follow along.
export const gateEditHTML = g => `<div id="egates" data-g="${g}"><label class="f">Gates <span class="sub">(tap to change)</span></label><div class="gstrip gwrap">${editChips(g)}</div><p class="sub" id="egline">${G.esc(gateLine(g))}</p></div>`;
const editChips = g => [...g].map((v, i) => `<button type="button" class="gchip ${v === '.' ? '' : v}" data-a="gedit" data-i="${i}" aria-label="Gate ${i + 1}, ${WORD[v]}">${i + 1}${SMALL[v]}</button>`).join('');
export function gateEditTap(i, buttons) {
  const box = document.getElementById('egates'), g = box.dataset.g, v = {c: 't', t: 's', s: '.', '.': 'c'}[g[i]], next = g.slice(0, i) + v + g.slice(i + 1);
  box.dataset.g = next; box.querySelector('.gstrip').innerHTML = editChips(next); box.querySelector('#egline').textContent = gateLine(next);
  const k = touchButton(buttons)?.id, now = k ? {[k]: Number(document.getElementById('ec_' + k)?.value) || 0} : {};
  Object.entries(gateCounts(now, next, buttons, g)).forEach(([id, n]) => { const el = document.getElementById('ec_' + id); if (el) el.value = n; });
}
