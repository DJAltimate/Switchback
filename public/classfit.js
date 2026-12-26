// Box stock or modified trucks, and which trucks fit which class (the logic is in lib/fit.js). The parts shown in
// My garage, on the registration form's truck picker and on the competition's Classes card.
import {SCALES, BRANDS, modelsOf, findModel} from './lib/trucks.js';
import {BUILDS, buildText, cleanBuild, cleanFit, fitOf, guessFit, fits, fitText, groupTrucks, rightScale, scalesText, scaleOn, setAllScale, setClassScale, stockHint} from './lib/fit.js';
let G = {};
const esc = s => G.esc(s);
// deps: db, user, esc, toast, state (the open event: cars), compClass(event class) = the competition class or null,
// redrawReg = draw the registration form's classes again
export function initFit(deps) { G = deps;
  document.addEventListener('click', e => { const t = e.target.closest?.('[data-fitbuild]'); if (t) setBuild(t).catch(x => { t.disabled = false; G.toast('Could not save: ' + (x.message || x)); }); });
  document.addEventListener('change', e => { if (e.target.matches?.('.fitcar select')) rowChanged(e.target); });
  document.addEventListener('click', e => { const t = e.target.closest?.('[data-fc]'); if (t) rowButton(t); }); }

// The competition's setting for an event's class; an event-only class goes by its name.
// cc = its competition class, when it's not the open event's.
export const fitFor = (k, cc = G.compClass(k)) => (cc?.fit ? fitOf(cc) : fitOf({name: k.name}));

// ---- one-tap answer, in the garage and on the registration form ----
const buildButtons = id => BUILDS.map(([v, t]) => `<button type="button" class="btn sm" data-fitbuild="${v}" data-id="${esc(id)}">${t}</button>`).join('');
async function setBuild(t) {
  const id = t.dataset.id, build = cleanBuild(t.dataset.fitbuild); t.disabled = true;
  await G.db().set(`profiles/${G.user().uid}/cars/${id}`, {build});
  const c = (G.state().cars || []).find(x => x.id === id); if (c) c.build = build;
  G.garage(id, build); if (t.closest('#rf')) G.redrawReg();
}

// ---- My garage ----
export const buildField = c => `<label class="f">Is it box stock?</label><select id="cf_build"><option value="">Choose\u2026</option>${BUILDS.map(([v, t]) => `<option value="${v}" ${c?.build === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
  <p class="sub">${stockHint(c?.scale)} Check your class\u2019s rules for the details. Tech looks at every truck at check-in.</p>`;
export const readBuild = () => cleanBuild(document.getElementById('cf_build')?.value);
export const buildAsk = c => (c.build ? '' : `<div class="note carmatch">Is this truck box stock? <span class="sub">No aftermarket parts, no added weight.</span><div class="row">${buildButtons(c.id)}</div></div>`);
// Check-in moved a truck out of a stock class: offer to fix it in the garage. hist = [{c: event, e: entry}].
const seenKey = (cid, id) => `rcc_moved_${cid}_${id}`;
export function movedNotes(cars, hist) {
  const out = [];
  for (const {c, e} of hist || []) for (const x of Object.values(e.carsFor || {}).flatMap(o => Object.values(o || {}))) {
    const car = x?.moved && (cars || []).find(y => y.id === x.id); if (!car || car.build === 'modified' || out.some(o => o.car === car)) continue;
    try { if (localStorage.getItem(seenKey(c.id, car.id))) continue; } catch (err) {}
    out.push({c, car});
  }
  return out.map(({c, car}) => `<div class="note">At check-in for <b>${esc(c.name)}</b>, <b>${esc(car.name)}</b> wasn\u2019t box stock, so it moved to another class.
    <div class="row"><button class="btn pri sm" data-fitbuild="modified" data-id="${esc(car.id)}">Mark it modified</button><button class="btn sm" data-fitbuild="stock" data-id="${esc(car.id)}" data-seen="${esc(c.id)}">It\u2019s box stock again</button></div></div>`).join('');
}
document.addEventListener('click', e => { const t = e.target.closest?.('[data-seen]'); if (t) try { localStorage.setItem(seenKey(t.dataset.seen, t.dataset.id), '1'); } catch (x) {} }, true);

// ---- registration: the truck menu for one entry ----
const cap = s => s[0].toUpperCase() + s.slice(1);
export function truckOptions(cars, k, v, lab) {
  const g = groupTrucks(cars, fitFor(k)), opt = ({car}) => `<option value="${esc(car.id)}" ${v === car.id ? 'selected' : ''}>${esc(lab(car))}</option>`;
  if (!g.ask.length && !g.no.length && !g.ban.length) return g.yes.map(opt).join('');
  const box = (label, l) => (l.length ? `<optgroup label="${label}">${l.map(opt).join('')}</optgroup>` : '');
  return box('Fits this class', g.yes) + box('Might fit', g.ask) + box('Doesn\u2019t fit this class', g.no) + box('Not allowed in this class', g.ban).replace(/<option /g, '<option disabled ');
}
// With "only list trucks of the right scale" on, and none in the garage. add = the form can add a truck right here.
export const noTrucks = (k, add) => `<div class="note fitnote">This class takes ${esc(scalesText(fitFor(k)))} trucks, and you don\u2019t have one in your garage yet. You can still register and choose at check-in.<div class="row">${add ? '<button type="button" class="btn sm" data-rq="add">+ Add a truck</button>' : '<a class="btn sm" href="#/me">Add a truck in My garage</a>'}</div></div>`;
// Setup: one switch for every class, and one for each class that takes only some scales. D = the event being edited;
// ccOf(class) = its competition class.
const limitedIn = ccOf => k => fitFor(k, ccOf(k)).scales.length > 0;
export function scaleOnlyHTML(D, ccOf) {
  const all = D.classes || [], lim = all.filter(limitedIn(ccOf)), n = lim.filter(k => scaleOn(D, k)).length, on = lim.length ? n === lim.length : !!D.scaleOnly;
  const row = (k, i) => { const s = scalesText(fitFor(k, ccOf(k))), name = `<b>${esc(k.name || 'Class')}</b>`;
    return s ? `<label class="tick"><input type="checkbox" style="flex:none" data-scalek="${i}" ${scaleOn(D, k) ? 'checked' : ''}> <span>${name}: ${scaleOn(D, k) ? `only ${esc(s)}` : `every truck shows (class takes ${esc(s)})`}</span></label>` : `<div class="sub">${name}: takes any scale, so every truck shows</div>`; };
  setTimeout(() => { const el = document.querySelector('[data-scaleall]'); if (el) el.indeterminate = n > 0 && !on; }, 0);
  return `<div class="card" id="scaleonly"><label class="f" style="margin-top:0"><input type="checkbox" data-scaleall ${on ? 'checked' : ''}> Only show trucks that match the class scale</label>
  <p class="sub">When drivers register, the class\u2019s truck menu leaves out the trucks in their garage that are another scale. Trucks with no scale filled in still show, marked \u201cadd a scale\u201d. Drivers who are already registered keep their truck.</p>
  <p class="sub">The box above turns every class on or off. You can also choose class by class:${n && !on ? ` <b>on for ${n} of ${lim.length}</b>.` : ''}</p><div id="scalelist">${all.map(row).join('')}</div>
  <p class="sub">${D.compId ? `Scales are set for each class on the <a href="#/k/${esc(D.compId)}">competition page</a>. Until then, they come from the class name.` : 'Scales come from the class names, such as \u201c1/24 Stock\u201d.'}</p></div>`;
}
// Draws the card again after a change (t = what was tapped or typed in), keeping the focus.
export function scaleChanged(D, t, ccOf) {
  if (t.matches('[data-scaleall]')) setAllScale(D, t.checked); else if (t.dataset.scalek) setClassScale(D, D.classes[Number(t.dataset.scalek)], t.checked, limitedIn(ccOf));
  const el = document.getElementById('scaleonly'), at = el?.contains(t) ? (t.dataset.scalek ? `[data-scalek="${t.dataset.scalek}"]` : '[data-scaleall]') : ''; if (!el) return;
  el.outerHTML = scaleOnlyHTML(D, ccOf); if (at) document.querySelector(at)?.focus({preventScroll: true});
}
// The only truck that surely fits and isn't taken by another entry in the class, to start with.
export function onlyTruck(cars, k, taken) { const l = groupTrucks(cars, fitFor(k)).yes.filter(x => !taken.includes(x.car.id)); return l.length === 1 ? l[0].car.id : ''; }
// What to say under the menu about the truck that was picked.
export function truckNote(car, k) {
  const r = car ? fits(car, fitFor(k)) : {ok: true}; if (r.ok) return '';
  if (r.ask === 'build') return `<div class="note fitnote">Is <b>${esc(car.name)}</b> box stock? This class is box stock only. <span class="sub">${stockHint(car.scale)}</span><div class="row">${buildButtons(car.id).replace(/<button[^>]*data-fitbuild="unsure"[^>]*>.*?<\/button>/, car.build === 'unsure' ? '' : '$&')}</div>${car.build === 'unsure' ? '<span class="sub">You said you\u2019re not sure. That\u2019s fine: tech will tell you at check-in.</span>' : ''}</div>`;
  if (r.ask === 'scale') return `<div class="note fitnote">We don\u2019t know <b>${esc(car.name)}</b>\u2019s scale. Set it in <a href="#/me">My garage</a> so we can check that it fits.</div>`;
  if (r.banned) return `<div class="note fitnote warnline"><b>${esc(car.name)}</b> can\u2019t be entered here: ${esc(r.why)}. Pick another truck. If its model is wrong, fix it in <a href="#/me">My garage</a>.</div>`;
  return `<div class="note fitnote warnline"><b>${esc(car.name)}</b> may not be allowed: ${esc(r.why)}. You can still pick it, and tech decides at check-in.</div>`;
}
// all = the whole garage, when cars leaves out trucks of other scales.
export const fitLine = (k, cars, all = cars) => { const f = fitFor(k); if (!f.scales.length && f.build === 'any' && !f.only.length && !f.not.length) return '';
  return `<div class="sub fitline">Trucks: ${esc(fitText(f))}${cars?.length && !groupTrucks(cars, f).yes.length && !groupTrucks(cars, f).ask.length ? '. None of the trucks in your garage fit.' : ''}${cars?.length && cars.length < all.length ? '. Your trucks in other scales aren\u2019t listed.' : ''}</div>`; };

// ---- check-in: what the driver said about the truck, and whether it fits ----
export function checkinNote(car, k) {
  if (!car?.id) return ''; const f = fitFor(k), known = car.build !== undefined || car.scale || car.model; if (!known) return '';
  const said = car.moved ? 'moved here at check-in' : f.build === 'stock' ? (car.build === 'stock' ? 'driver says box stock' : car.build === 'modified' ? '' : 'driver didn\u2019t say if it\u2019s box stock') : '';
  const r = fits(car, f);
  return (said ? `<span class="sub">${said}</span> ` : '') + (car.allowed ? '<span class="sub">allowed here by an organizer</span> ' : '') + (r.ok === false ? `<span class="pill w">${esc(cap(r.why))}</span>` : '');
}

// ---- competition page: the Classes form ----
export const classFitText = k => esc(fitText(fitOf(k)));
export function fitFields(k, i) {
  const f = fitOf(k), l = w => carRows(k.fit && Array.isArray(k.fit[w]) ? k.fit[w] : f[w], w);
  return `<fieldset class="fitset"><legend>Which trucks fit</legend><div class="row wrap">${SCALES.map(s => `<label class="tick"><input type="checkbox" class="cl-sc" data-i="${i}" value="${s}" ${f.scales.includes(s) ? 'checked' : ''}> ${s}</label>`).join('')}</div>
    <p class="sub">Tick none to allow every scale.</p>
    <label class="f2">Box stock or modified<select class="cl-build" data-i="${i}"><option value="any">Both allowed</option><option value="stock" ${f.build === 'stock' ? 'selected' : ''}>Box stock only</option></select></label>
    <div class="f">Trucks not allowed <span class="muted">(optional)</span></div><p class="sub">Drivers can\u2019t register these in this class. An organizer can still allow one at check-in.</p>
    <div class="fitcars" data-list="not" data-i="${i}">${l('not')}</div>
    <div class="f">Only these trucks <span class="muted">(optional)</span></div><p class="sub">Leave empty for any truck. Others get a warning, and tech decides at check-in.</p>
    <div class="fitcars" data-list="only" data-i="${i}">${l('only')}</div></fieldset>`;
}
// The truck lists: the garage's brand and model menus, one row per truck, with + and \u2212. While the form is open a row is
// what its boxes say: {b: brand or '_other', k: model, '_any' or '_other', t: typed text}, each '' until chosen.
const rowOf = x => ('b' in x ? x : !x.brand ? {b: '_other', k: '', t: x.kit} : !x.kit ? {b: x.brand, k: '_any', t: ''} : findModel(x.brand, x.kit) ? {b: x.brand, k: x.kit, t: ''} : {b: x.brand, k: '_other', t: x.kit});
const carOfRow = r => (r.b === '_other' ? {brand: '', kit: r.t} : {brand: r.b, kit: r.k === '_any' ? '' : r.k === '_other' ? r.t : r.k});
const rowGap = r => (!r.b ? '' : r.b === '_other' ? (r.t.trim() ? '' : 'Type the truck') : !r.k ? `Choose the ${r.b} model, or \u201cAny model\u201d` : r.k === '_other' && !r.t.trim() ? `Type the ${r.b} model` : '');
function carRows(list, which) {
  const o = (v, t, on) => `<option value="${esc(v)}" ${v === on ? 'selected' : ''}>${esc(t)}</option>`, opts = (l, on) => l.map(m => o(m.name, m.name, on)).join('');
  return list.map(rowOf).map((r, n) => {
    const ms = modelsOf(r.b), now = ms.filter(m => !m.older), old = ms.filter(m => m.older), text = ph => `<input type="text" class="fc-t" maxlength="60" aria-label="${ph}" placeholder="${ph}" value="${esc(r.t)}">`;
    return `<div class="fitcar" data-n="${n}"><select class="fc-b" aria-label="Brand">${o('', 'Brand\u2026', r.b)}${BRANDS.map(b => o(b, b, r.b)).join('')}${o('_other', 'Other brand', r.b)}</select>
      ${r.b === '_other' ? text('Type the truck') : `<select class="fc-k" aria-label="Model" ${r.b ? '' : 'disabled'}>${o('', 'Model\u2026', r.k)}${o('_any', 'Any model', r.k)}${old.length ? `<optgroup label="Current">${opts(now, r.k)}</optgroup><optgroup label="Older">${opts(old, r.k)}</optgroup>` : opts(now, r.k)}${o('_other', 'Other', r.k)}</select>`}
      <button type="button" class="btn sm" data-fc="del" aria-label="Remove this truck">\u2212</button>${r.b !== '_other' && r.k === '_other' ? text('Type the model') : ''}</div>`; }).join('')
    + `<button type="button" class="btn sm" data-fc="add">+ ${which === 'not' ? 'Add a truck that isn\u2019t allowed' : 'Add a truck'}</button>`;
}
const readRows = box => [...box.querySelectorAll('.fitcar')].map(el => { const v = c => el.querySelector(c)?.value || ''; return {b: v('.fc-b'), k: v('.fc-k'), t: v('.fc-t')}; });
const drawRows = (box, rows) => { box.innerHTML = carRows(rows, box.dataset.list); };
function rowChanged(t) {
  const box = t.closest('.fitcars'), n = Number(t.closest('.fitcar').dataset.n), rows = readRows(box), brand = t.classList.contains('fc-b');
  if (brand) Object.assign(rows[n], {k: '', t: ''});
  drawRows(box, rows); const el = box.querySelector(`.fitcar[data-n="${n}"]`);
  (rows[n].b === '_other' || rows[n].k === '_other' ? el.querySelector('.fc-t') : el.querySelector(brand ? '.fc-b' : '.fc-k'))?.focus({preventScroll: true});
}
function rowButton(t) {
  const box = t.closest('.fitcars'), rows = readRows(box), add = t.dataset.fc === 'add';
  if (add) rows.push({b: '', k: '', t: ''}); else rows.splice(Number(t.closest('.fitcar').dataset.n), 1);
  drawRows(box, rows); (add ? [...box.querySelectorAll('.fc-b')].pop() : box.querySelector('[data-fc=add]')).focus({preventScroll: true});
}
// A truck that is only half chosen: says what's missing and goes there. '' when all is well. Empty rows are left out.
export function fitGap() {
  for (const box of document.querySelectorAll('.fitcars')) for (const [n, r] of readRows(box).entries()) { const gap = rowGap(r); if (!gap) continue;
    const el = box.querySelector(`.fitcar[data-n="${n}"]`), at = el.querySelector('.fc-t') || el.querySelector('.fc-k'); at.scrollIntoView({block: 'center'}); at.focus({preventScroll: true}); return gap + ', or tap \u2212 to remove that truck.'; }
  return '';
}
// What the form says. A class nobody has set keeps going by its name, until something here differs from that.
// done = saving; before that, rows still being filled in are kept as they are, for a redraw.
export function readFit(k, i, done) {
  const q = c => document.querySelector(`.${c}[data-i="${i}"]`); if (!q('cl-build')) return k.fit;
  const rows = w => readRows(document.querySelector(`.fitcars[data-list="${w}"][data-i="${i}"]`)), form = {scales: [...document.querySelectorAll(`.cl-sc[data-i="${i}"]:checked`)].map(x => x.value), build: q('cl-build').value};
  if (!done) return {...form, only: rows('only'), not: rows('not'), guess: !k.fit || !!k.fit.guess};
  const f = cleanFit({...form, only: rows('only').map(carOfRow), not: rows('not').map(carOfRow)});
  return (!k.fit || k.fit.guess) && JSON.stringify(f) === JSON.stringify(guessFit(k.name)) ? undefined : f;
}
export {buildText};
