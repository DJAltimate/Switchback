// Box stock or modified trucks, and which trucks fit which class (the logic is in lib/fit.js). The parts shown in
// My garage, on the registration form's truck picker and on the competition's Classes card.
import {SCALES} from './lib/trucks.js';
import {BUILDS, buildText, cleanBuild, cleanFit, fitOf, guessFit, fits, fitText, groupTrucks, stockHint} from './lib/fit.js';
let G = {};
const esc = s => G.esc(s);
// deps: db, user, esc, toast, state (the open event: cars), compClass(event class) = the competition class or null,
// redrawReg = draw the registration form's classes again
export function initFit(deps) { G = deps;
  document.addEventListener('click', e => { const t = e.target.closest?.('[data-fitbuild]'); if (t) setBuild(t).catch(x => { t.disabled = false; G.toast('Could not save: ' + (x.message || x)); }); }); }

// The competition's setting for an event's class; an event-only class goes by its name.
export const fitFor = k => { const cc = G.compClass(k); return cc?.fit ? fitOf(cc) : fitOf({name: k.name}); };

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
  if (!g.ask.length && !g.no.length) return g.yes.map(opt).join('');
  const box = (label, l) => (l.length ? `<optgroup label="${label}">${l.map(opt).join('')}</optgroup>` : '');
  return box('Fits this class', g.yes) + box('Might fit', g.ask) + box('Doesn\u2019t fit this class', g.no);
}
// The only truck that surely fits and isn't taken by another entry in the class, to start with.
export function onlyTruck(cars, k, taken) { const l = groupTrucks(cars, fitFor(k)).yes.filter(x => !taken.includes(x.car.id)); return l.length === 1 ? l[0].car.id : ''; }
// What to say under the menu about the truck that was picked.
export function truckNote(car, k) {
  const r = car ? fits(car, fitFor(k)) : {ok: true}; if (r.ok) return '';
  if (r.ask === 'build') return `<div class="note fitnote">Is <b>${esc(car.name)}</b> box stock? This class is box stock only. <span class="sub">${stockHint(car.scale)}</span><div class="row">${buildButtons(car.id).replace(/<button[^>]*data-fitbuild="unsure"[^>]*>.*?<\/button>/, car.build === 'unsure' ? '' : '$&')}</div>${car.build === 'unsure' ? '<span class="sub">You said you\u2019re not sure. That\u2019s fine: tech will tell you at check-in.</span>' : ''}</div>`;
  if (r.ask === 'scale') return `<div class="note fitnote">We don\u2019t know <b>${esc(car.name)}</b>\u2019s scale. Set it in <a href="#/me">My garage</a> so we can check that it fits.</div>`;
  return `<div class="note fitnote warnline"><b>${esc(car.name)}</b> may not be allowed: ${esc(r.why)}. You can still pick it, and tech decides at check-in.</div>`;
}
export const fitLine = (k, cars) => { const f = fitFor(k); if (!f.scales.length && f.build === 'any' && !f.only && !f.not) return '';
  return `<div class="sub fitline">Trucks: ${esc(fitText(f))}${cars?.length && !groupTrucks(cars, f).yes.length && !groupTrucks(cars, f).ask.length ? '. None of the trucks in your garage fit.' : ''}</div>`; };

// ---- check-in: what the driver said about the truck, and whether it fits ----
export function checkinNote(car, k) {
  if (!car?.id) return ''; const f = fitFor(k), known = car.build !== undefined || car.scale; if (!known) return '';
  const said = car.moved ? 'moved here at check-in' : f.build === 'stock' ? (car.build === 'stock' ? 'driver says box stock' : car.build === 'modified' ? '' : 'driver didn\u2019t say if it\u2019s box stock') : '';
  const r = fits(car, f);
  return (said ? `<span class="sub">${said}</span> ` : '') + (r.ok === false ? `<span class="pill w">${esc(cap(r.why))}</span>` : '');
}

// ---- competition page: the Classes form ----
export const classFitText = k => esc(fitText(fitOf(k)));
export function fitFields(k, i) {
  const f = fitOf(k);
  return `<fieldset class="fitset"><legend>Which trucks fit</legend><div class="row wrap">${SCALES.map(s => `<label class="tick"><input type="checkbox" class="cl-sc" data-i="${i}" value="${s}" ${f.scales.includes(s) ? 'checked' : ''}> ${s}</label>`).join('')}</div>
    <p class="sub">Tick none to allow every scale.</p>
    <label class="f2">Box stock or modified<select class="cl-build" data-i="${i}"><option value="any">Both allowed</option><option value="stock" ${f.build === 'stock' ? 'selected' : ''}>Box stock only</option></select></label>
    <label class="f">Models not allowed <span class="muted">(optional)</span></label><input type="text" class="cl-not" data-i="${i}" maxlength="300" value="${esc(f.not)}" placeholder="e.g. Capra, Ascent 18 Apex">
    <label class="f">Only these models <span class="muted">(optional)</span></label><input type="text" class="cl-only" data-i="${i}" maxlength="300" value="${esc(f.only)}" placeholder="Leave blank for any model"></fieldset>`;
}
// What the form says. A class nobody has set keeps going by its name, until something here differs from that.
export function readFit(k, i) {
  const q = c => document.querySelector(`.${c}[data-i="${i}"]`); if (!q('cl-build')) return k.fit;
  const f = cleanFit({scales: [...document.querySelectorAll(`.cl-sc[data-i="${i}"]:checked`)].map(x => x.value), build: q('cl-build').value, only: q('cl-only').value, not: q('cl-not').value});
  return !k.fit && JSON.stringify(f) === JSON.stringify(guessFit(k.name)) ? undefined : f;
}
export {buildText};
