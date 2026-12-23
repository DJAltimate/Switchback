// Gate-by-gate scoring on the judge's card: the strip of gates, the big button for the gate the driver is on, the finish,
// and the gate rows on the compare and score-edit screens. The rules are in lib/gates.js.
// The judge's card (J in app.js) holds: gates (the string), fin (the driver crossed the finish), gsel (the gate a judge
// opened to fix, 'B0' for the first bonus stop, or 'F'; null = where the driver is). J.gates is undefined on a run scored without gates.
import {currentGate, currentStop, gateDiffs, stopDiffs, gateLine, stopLine, stopName, stopDone, stops, numbered, gatesKey, setGate, setBonus, pickSide, redoStop, clearedButton, skipButton, touchButton, gateCounts} from './lib/gates.js';
let G = {};
export function initGates(g) { G = g; }
const WORD = {c: 'cleared', t: 'touched', s: 'skipped', '.': 'not reached'}, SMALL = {c: '<small>\u2713</small>', t: '<small>touch</small>', s: '<small>skip</small>', '.': ''};
export const isGateButton = (buttons, b) => [clearedButton(buttons)?.id, touchButton(buttons)?.id, skipButton(buttons)?.id].includes(b.id);
export const gateAt = J => typeof J.gsel === 'number' ? J.gsel : currentGate(J.gates);
// What a tapped chip opens: a gate's position, or 'F' or 'B0' as they are.
export const chipAt = t => /^\d+$/.test(t.dataset.i) ? Number(t.dataset.i) : t.dataset.i;
// The bonus stop on show: the one a judge opened, or the one the driver is at.
const stopAt = J => typeof J.gsel === 'string' && J.gsel[0] === 'B' ? Number(J.gsel.slice(1)) : J.gsel == null && !J.fin ? currentStop(J.gates) : -1;
// The gate number a penalty tapped now belongs to; undefined once the driver is past the last gate.
export const tapGate = J => { if (J.gates == null || (J.fin && J.gsel == null)) return undefined; const i = gateAt(J); return i < numbered(J.gates).length ? i + 1 : undefined; };

const stopChip = (f, i, J, now) => { const made = [...f.marks].filter(v => v === 'm').length, bad = f.marks.includes('t');
  return `<button class="gchip gb ${bad ? 't' : stopDone(f) ? (made ? 'c' : 'x') : ''} ${now ? 'now' : ''} ${J.gsel === 'B' + i ? 'sel' : ''}" id="gc_B${i}" data-a="gsel" data-i="B${i}" aria-pressed="${J.gsel === 'B' + i}" aria-label="Bonus ${stopName(f)}, ${G.esc(stopLine(f))}">B${f.side && f.marks !== '.' ? `<small>${made}/${f.marks.length}</small>` : ''}</button>`; };
const chips = J => { const num = numbered(J.gates), at = currentGate(J.gates), n = num.length, bs = stops(J.gates), cur = J.fin ? -1 : currentStop(J.gates);
  const chip = (i, cls, txt, label) => `<button class="gchip ${cls}" id="gc_${i}" data-a="gsel" data-i="${i}" aria-pressed="${J.gsel === i}" aria-label="${label}">${txt}</button>`;
  const after = k => bs.map((f, i) => f.after === k ? stopChip(f, i, J, i === cur) : '').join('');
  return after(0) + [...num].map((v, i) => chip(i, `${v === '.' ? '' : v} ${!J.fin && cur < 0 && at === i ? 'now' : ''} ${J.gsel === i ? 'sel' : ''}`, (i + 1) + SMALL[v], `Gate ${i + 1}, ${WORD[v]}`) + after(i + 1)).join('')
    + chip('F', `end ${J.fin ? 'c' : cur < 0 && at === n ? 'now' : ''} ${J.gsel === 'F' ? 'sel' : ''}`, 'F', J.fin ? 'Finished' : 'Finish'); };
// A way round a fork on a button: its name, if it has one, and how many bonus gates it has.
const way = (f, v) => f.an ? `${G.esc(f[v + 'n'])}<small>${many(f[v])}</small>` : many(f[v]);
const many = n => n ? `${n} bonus gate${n > 1 ? 's' : ''}` : 'No bonus gates';
// A bonus stop: pick the way the driver took, then mark each bonus gate on it.
function stopAction(J, k, touch) {
  const f = stops(J.gates)[k], fix = J.gsel != null, back = fix ? `<button class="btn gback" data-a="gsel" data-i="B${k}" aria-label="Back">\u2715</button>` : '';
  const b = (i, v, cls, txt) => `<button class="btn ${cls}" data-a="gbonus" data-k="${k}" data-i="${i}" data-v="${v}">${txt}</button>`;
  if (!f.side) return ['a', 'b'].map(v => b('', v, 'gmain gway', way(f, v))).join('') + back;
  const i = f.marks.indexOf('.'); if (i < 0) return b('', 'redo', 'gmain', 'Mark these bonus gates again') + back;
  return b(i, 'x', 'gskip', 'Missed') + (touch ? b(i, 't', 'gskip gtouch', 'Gate touch') : '') + b(i, 'm', 'ok gmain', f.marks.length > 1 ? `Bonus ${i + 1} of ${f.marks.length} made` : 'Bonus gate made') + back;
}
function action(J, clock, touch) {
  const k = stopAt(J); if (k >= 0) return stopAction(J, k, touch);
  const num = numbered(J.gates), n = num.length, at = currentGate(J.gates), i = J.gsel, btn = (a, v, k, cls, txt) => `<button class="btn ${cls}" data-a="${a}" data-v="${v}" data-i="${k}">${txt}</button>`;
  const back = `<button class="btn gback" data-a="gsel" data-i="${i}" aria-label="Back">\u2715</button>`, left = [...num].filter(v => v === '.').length;
  const finish = btn('gfin', '', '', 'ok gmain', left ? `Finish line: ${left} skipped` : clock ? 'Finish line: stop timer' : 'Course run is over');
  if (i === 'F') return J.fin ? btn('gunfin', '', '', 'gmain', clock ? 'Not finished: restart timer' : 'Not finished yet') + back : finish + back;
  if (i != null) { const v = J.gates[i], o = (k, txt) => btn('gmark', k, i, v === k ? 'pri gmain' : 'gmain', txt);
    // Only the latest gate can go back to blank: an earlier one was passed, so it's either cleared or skipped.
    return o('s', 'Skipped') + (touch ? o('t', 'Touched') : '') + o('c', 'Cleared') + (v !== '.' && i === at - 1 && !J.fin ? o('.', 'Not yet') : '') + back; }
  if (J.fin) return '';
  return at < n ? btn('gmark', 's', at, 'gskip', 'Skipped') + (touch ? btn('gmark', 't', at, 'gskip gtouch', 'Gate touch') : '') + btn('gmark', 'c', at, 'ok gmain', `Gate ${at + 1} cleared`) : finish;
}
const where = J => { const k = stopAt(J), f = stops(J.gates)[k], at = currentGate(J.gates), n = numbered(J.gates).length;
  if (f) return !f.side ? `Fork ${stopName(f)}: which way did they go?` : `Bonus ${stopName(f)}${J.gsel == null ? '' : `: ${G.esc(stopLine(f))}`}`;
  return J.gsel === 'F' ? 'Finish' : J.gsel != null ? `Gate ${J.gsel + 1}: penalties count here` : J.fin ? 'Finished. Bonus still counts.' : at < n ? `Other penalties count at gate ${at + 1}` : 'All gates done'; };
export const gateBarHTML = (J, clock, buttons) => `<div class="gstrip" role="group" aria-label="Gates">${chips(J)}</div><div class="gpn"><span>${where(J)}</span><span class="pc" id="gpn"></span></div>${(a => a ? `<div class="gact ${J.gsel != null ? 'fix' : ''}">${a}</div>` : '')(action(J, clock, !!touchButton(buttons)))}`;

// Keeps the gate in play in view when the strip is wider than the phone.
export function showGate(J) {
  const k = stopAt(J), at = currentGate(J.gates), el = document.getElementById('gc_' + (J.gsel ?? (J.fin ? 'F' : k >= 0 ? 'B' + k : at < numbered(J.gates).length ? at : 'F'))), box = el?.parentElement; if (!box) return;
  box.scrollLeft = el.offsetLeft - box.offsetLeft - (box.clientWidth - el.offsetWidth) / 2;
}
// The other judge's gates, beside mine while the run is on.
export function paintGatePartner(J, partner, card) {
  const el = document.getElementById('gpn'); if (!el) return;
  const g = card?.gates, bad = g ? gateDiffs(J.gates, g, true) : [], badB = g ? stopDiffs(J.gates, g, true) : [];
  [...numbered(J.gates)].forEach((_, i) => document.getElementById('gc_' + i)?.classList.toggle('diff', bad.includes(i)));
  stops(J.gates).forEach((_, i) => document.getElementById('gc_B' + i)?.classList.toggle('diff', badB.includes(i)));
  const at = g ? currentGate(g) : 0, same = !!g && gatesKey(g) === gatesKey(J.gates) && !!card.fin === !!J.fin, diff = bad.length || badB.length;
  el.className = 'pc ' + (diff ? 'bad' : same ? 'ok' : '');
  el.textContent = !partner?.uid ? 'No partner yet' : !g ? `${partner.name}: waiting` : diff ? `${partner.name}: ${bad.length ? `gate ${bad.map(i => i + 1).join(', ')}` : 'bonus'} differs \u26a0` : `${partner.name}: ${card.fin ? 'finished' : currentStop(g) >= 0 ? 'at the bonus' : at < numbered(g).length ? 'gate ' + (at + 1) : 'at the finish'}${same ? ' \u2713' : ''}`;
}
// The gates after a tap on a bonus stop (t = the button): the way picked, one bonus gate marked, or start that stop again.
export const bonusTap = (g, t) => { const k = Number(t.dataset.k), v = t.dataset.v; return v === 'redo' ? redoStop(g, k) : t.dataset.i === '' ? pickSide(g, k, v) : setBonus(g, k, Number(t.dataset.i), v); };
// The same for a tap on the compare screen, which can also be on a numbered gate.
export const compareTap = (g, t) => t.dataset.k ? bonusTap(g, t) : setGate(g, Number(t.dataset.i), t.dataset.v);
// Compare screen: only the gates the two cards disagree on, each with buttons to change mine.
export function gateCompareHTML(mine, card, locked, pname) {
  const bad = card ? gateDiffs(mine, card.gates) : [], badB = card ? stopDiffs(mine, card.gates) : [], theirs = stops(card?.gates);
  return `<div class="cmpr gcl"><span>${G.esc(gateLine(mine))}</span>${!card ? '' : bad.length || badB.length ? '<span class="badm">\u26a0</span>' : '<span class="okm">\u2713</span>'}</div>` + bad.map(i => `<div class="cmpr bad gcd"><span><b>Gate ${i + 1}</b> <span class="sub">${G.esc(pname)}: ${WORD[card.gates?.[i] || '.']}</span></span><span class="row">${[['c', 'Cleared'], ['t', 'Touched'], ['s', 'Skipped'], ['.', 'Not reached']].map(([v, t]) => `<button class="btn sm ${mine[i] === v ? 'pri' : ''}" data-a="gset" data-v="${v}" data-i="${i}" aria-pressed="${mine[i] === v}" ${locked ? 'disabled' : ''}>${t}</button>`).join('')}</span></div>`).join('')
    + badB.map(k => { const f = stops(mine)[k], o = theirs.find(x => x.after === f.after), b = (i, v, txt, on) => `<button class="btn sm ${on ? 'pri' : ''}" data-a="gset" data-k="${k}" data-v="${v}" data-i="${i}" aria-pressed="${on}" ${locked ? 'disabled' : ''}>${txt}</button>`;
      return `<div class="cmpr bad gcd"><span><b>Bonus ${stopName(f)}</b> <span class="sub">${G.esc(pname)}: ${o ? G.esc(stopLine(o)) : 'not marked'}</span></span>${f.b == null ? '' : `<span class="row">${['a', 'b'].map(v => b('', v, way(f, v), f.side === v)).join('')}</span>`}${[...f.marks].map((m, i) => `<span class="row">${f.marks.length > 1 ? `<span class="gbn">${i + 1}</span>` : ''}${[['m', 'Made'], ['x', 'Missed'], ['t', 'Touched']].map(([v, t]) => b(i, v, t, m === v || (v === 'x' && m === '.'))).join('')}</span>`).join('')}</div>`; }).join('');
}
// Score editing: tap a gate to go round cleared, touched, skipped, not reached. The counts it decides follow along.
export const gateEditHTML = g => `<div id="egates" data-g="${G.esc(g)}"><label class="f">Gates <span class="sub">(tap to change)</span></label><div class="gstrip gwrap">${editChips(g)}</div><p class="sub" id="egline">${G.esc(gateLine(g))}</p></div>`;
const editChips = g => [...numbered(g)].map((v, i) => `<button type="button" class="gchip ${v === '.' ? '' : v}" data-a="gedit" data-i="${i}" aria-label="Gate ${i + 1}, ${WORD[v]}">${i + 1}${SMALL[v]}</button>`).join('')
  + stops(g).map((f, k) => `<div class="gbe"><span class="sub">Bonus ${stopName(f)}</span>${f.b == null ? '' : `<button type="button" class="btn sm" data-a="gedit" data-k="${k}">${f.side ? way(f, f.side) : 'Which way?'}</button>`}${[...f.marks].map((v, i) => `<button type="button" class="gchip ${{m: 'c', t: 't'}[v] || ''}" data-a="gedit" data-k="${k}" data-i="${i}" aria-label="Bonus gate ${i + 1}, ${{m: 'made', t: 'touched'}[v] || 'missed'}">${i + 1}<small>${{m: '\u2713', t: 'touch'}[v] || 'miss'}</small></button>`).join('')}</div>`).join('');
// The gates after a tap in score editing: each chip goes round its choices.
function editTap(g, d) {
  if (d.k === undefined) { const i = Number(d.i); return setGate(g, i, {c: 't', t: 's', s: '.', '.': 'c'}[g[i]]); }
  const k = Number(d.k), f = stops(g)[k]; if (d.i === undefined) return pickSide(g, k, f.side === 'a' ? 'b' : 'a');
  return setBonus(g, k, Number(d.i), {m: 't', t: 'x'}[f.marks[d.i]] || 'm');
}
export function gateEditTap(t, buttons) {
  const box = document.getElementById('egates'), g = box.dataset.g, next = editTap(g, t.dataset);
  box.dataset.g = next; box.querySelector('.gstrip').innerHTML = editChips(next); box.querySelector('#egline').textContent = gateLine(next);
  const now = Object.fromEntries(buttons.map(b => [b.id, Number(document.getElementById('ec_' + b.id)?.value) || 0]));
  Object.entries(gateCounts(now, next, buttons, g)).forEach(([id, n]) => { const el = document.getElementById('ec_' + id); if (el) el.value = n; });
}
