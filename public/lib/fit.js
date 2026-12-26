// Which trucks fit which class. Pure logic, tested in Node.
//
// A garage truck has build: 'stock' (box stock), 'modified', 'unsure', or nothing when the driver hasn't said yet.
// A competition class has fit = {scales: ['1/30', '1/32'], build: 'stock' | 'any', only: [trucks], not: [trucks]}.
// No scales = every scale. Box stock trucks may always enter a class that isn't box stock only. A class with no fit saved
// gets a guess from its name.
// only and not are lists of {brand, kit}, from the garage's menus: kit '' = any model of the brand; brand '' = a truck that
// isn't in the menus, kit being the words to look for. Before 2026-12-24 they were text with commas, which is still read.
// A truck on the not list can't be registered in the class (banned); at check-in an organizer can allow it (the entry's
// truck gets allowed: true). Anything else that doesn't fit is a warning: the driver can enter it, and tech decides.
import {SCALES, isBrand, findModel, listModel, matchTruck, truckModel, truckText} from './trucks.js';

export const BUILDS = [['stock', 'Box stock'], ['modified', 'Modified'], ['unsure', 'Not sure']];
export const buildText = b => (BUILDS.find(x => x[0] === b) || [, ''])[1];
export const cleanBuild = b => (BUILDS.some(x => x[0] === b) ? b : '');

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const terms = s => String(s || '').split(/[,\n;]/).map(x => x.trim()).filter(Boolean);

// 1/30 and 1/32 trucks race together, so a name with either one means both.
export function guessFit(name) {
  const n = String(name || '').toLowerCase(), scales = new Set(), add = (...l) => l.forEach(x => scales.add(x));
  if (/1\/3[02]|\b3[02](th|nd)\b|scx30|(small|standard) tile/.test(n)) add('1/32', '1/30');
  if (/1\/24|\b24th\b|scx24|xl tile/.test(n)) add('1/24');
  if (/1\/18|\b18th\b|trx-?4m|xl tile/.test(n)) add('1/18');
  if (/1\/10|\b10th\b/.test(n)) add('1/10');
  return {scales: SCALES.filter(s => scales.has(s)), build: /\bstock\b/.test(n) && !/\bmod/.test(n) ? 'stock' : 'any', only: [], not: []};
}
// A truck written as text: the listed model it names, a whole brand, or else the words as they are.
function carFromText(t) {
  const kit = String(t || '').trim().replace(/\s+/g, ' ').slice(0, 60), m = matchTruck(kit);
  return m?.sure && !m.body ? {brand: m.brand, kit: m.kit} : m && isBrand(m.brand) && !m.kit ? {brand: m.brand, kit: ''} : {brand: '', kit};
}
export function cleanCars(v) {
  const seen = new Set(), l = Array.isArray(v) ? v : terms(v).map(carFromText);
  return l.map(x => { const kit = String(x?.kit || '').trim().slice(0, 60); return isBrand(x?.brand) ? {brand: x.brand, kit} : carFromText(kit); })
    .filter(x => { const k = norm(x.brand + '|' + x.kit); return k && !seen.has(k) && seen.add(k); }).slice(0, 100);
}
export const carName = x => (x.kit ? truckText(x) : `any ${x.brand}`);
export const cleanFit = f => ({scales: SCALES.filter(s => (f?.scales || []).includes(s)), build: f?.build === 'stock' ? 'stock' : 'any',
  only: cleanCars(f?.only), not: cleanCars(f?.not)});
export const fitOf = k => (k?.fit ? cleanFit(k.fit) : guessFit(k?.name));

const listed = (l, and = 'and') => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ` ${and} ` + l[l.length - 1]);
export const scalesText = f => listed([...(f?.scales || [])].reverse().map(s => (s === 'Other' ? 'other scales' : s)));
export function fitText(f) {
  return [scalesText(f) || 'Any scale', f.build === 'stock' ? 'box stock only' : 'stock or modified', f.only.length ? `only ${listed(f.only.map(carName))}` : '', f.not.length ? `not ${listed(f.not.map(carName), 'or')}` : ''].filter(Boolean).join(' \u00b7 ');
}

// Do a truck's words have all of these? "Capra" finds "Axial UTB18 Capra", and "Mini 2" finds "Mini-2" and "Mini2", but not "Mini 24".
function wordHit(car, text) {
  const words = norm([car?.brand, car?.kit, car?.body, car?.model].join(' ')).split(' '), want = norm(text).split(' '), tight = want.join('');
  if (!tight) return false; if (want.every(w => words.includes(w))) return true;
  return words.some((_, a) => { let s = ''; for (let b = a; b < words.length && s.length < tight.length; b++) s += words[b]; return s === tight; });
}
// The first truck in a list that this one is, or null. A listed model only finds that exact model: Ascent-18 isn't Ascent-18 Apex.
export function modelHit(car, list) {
  const l = cleanCars(list); if (!l.length) return null; const me = truckModel(car);
  return l.find(x => (!x.brand ? wordHit(car, x.kit) : x.brand === me.brand && (!x.kit || (findModel(x.brand, x.kit) ? x.kit === me.kit : wordHit(car, x.kit))))) || null;
}
// What an entry keeps about its truck, as it was in the garage when registering (check-in can't read garages).
export const truckSnap = c => { const {brand, kit} = listModel(c) || {}; return {build: c?.build || '', scale: c?.scale || '', brand: brand || '', kit: kit || '', model: c?.model || ''}; };

// An event can list only the trucks whose scale a class takes: contest.scaleOnly is the switch for every class (off by
// default), and a class's own scaleOnly (true or false) goes before it.
export const scaleOn = (c, k) => !!(typeof k?.scaleOnly === 'boolean' ? k.scaleOnly : c?.scaleOnly);
export const setAllScale = (c, on) => { c.scaleOnly = !!on; (c.classes || []).forEach(k => { delete k.scaleOnly; }); };
// One class's switch. limited(class) = it takes only some scales. When all of those agree, that's the event's setting again,
// so a class added later follows it.
export function setClassScale(c, k, on, limited) {
  k.scaleOnly = !!on; const l = (c.classes || []).filter(limited);
  if (l.length && l.every(x => scaleOn(c, x) === scaleOn(c, l[0]))) setAllScale(c, scaleOn(c, l[0]));
}
// With it on, a truck with no scale
// still shows, so the driver can fill it in, and so do the trucks in keep: the ones already entered in the class.
export const wrongScale = (car, f) => !!(f.scales.length && car?.scale && !f.scales.includes(car.scale));
export const rightScale = (cars, f, keep = []) => (cars || []).filter(c => !wrongScale(c, f) || keep.includes(c.id));
export const enteredCars = (e, classId) => (!e || e.withdrawn ? [] : [...Object.values(e.carsFor?.[classId] || {}), e.cars?.[classId]].map(x => x?.id).filter(Boolean));

// {ok: true} | {ok: false, why, banned: true when it's on the not list} | {ok: null, ask: 'build' | 'scale', why} when the garage doesn't say enough.
export function fits(car, f) {
  const no = why => ({ok: false, why}), ask = (what, why) => ({ok: null, ask: what, why});
  const hit = car?.allowed ? null : modelHit(car, f.not); if (hit) return {...no(hit.kit ? `${carName(hit)} isn\u2019t allowed in this class` : `${hit.brand} trucks aren\u2019t allowed in this class`), banned: true};
  if (wrongScale(car, f)) return no(`it\u2019s ${car.scale === 'Other' ? 'another scale' : car.scale}, and this class takes ${scalesText(f)}`);
  if (f.only.length && String(car?.model || car?.kit || '').trim() && !modelHit(car, f.only)) return no(`this class only takes ${listed(f.only.map(carName))}`);
  if (f.build === 'stock' && car?.build === 'modified') return no('it\u2019s modified, and this class is box stock only');
  if (f.scales.length && !car?.scale) return ask('scale', 'its scale isn\u2019t set');
  if (f.build === 'stock' && car?.build !== 'stock') return ask('build', car?.build === 'unsure' ? 'you weren\u2019t sure if it\u2019s box stock' : 'box stock or modified isn\u2019t set');
  return {ok: true};
}

// Trucks for one class, in groups: those that fit, those we need to ask about, those that don't fit, and those not allowed.
export function groupTrucks(cars, f) {
  const out = {yes: [], ask: [], no: [], ban: []};
  (cars || []).forEach(car => { const r = fits(car, f); out[r.banned ? 'ban' : r.ok ? 'yes' : r.ok === null ? 'ask' : 'no'].push({car, ...r}); });
  return out;
}

// What counts as box stock, in short. The class rules have the full wording.
export function stockHint(scale) {
  const base = 'Box stock means the way it came out of the box: no aftermarket parts and no added weight.';
  if (scale === '1/30' || scale === '1/32') return base + ' Wheels and tires from another box stock truck are usually fine.';
  if (scale === '1/24' || scale === '1/18') return base + ' Different scale tires are usually fine.';
  return base;
}

// Classes a truck could move to when it turns out to be modified, best match first: the same class name with Modified
// instead of Stock, then the others it fits, then the rest. classes: [{id, name, fit}].
export function moveTargets(from, classes, car) {
  const twin = norm(String(from.name).replace(/\b(box )?stock\b/i, 'modified')), rank = k => (norm(k.name) === twin ? 0 : fits(car, k.fit).ok === true ? 1 : fits(car, k.fit).ok === null ? 2 : 3);
  return (classes || []).filter(k => k.id !== from.id).map((k, i) => ({k, r: rank(k), i})).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.k);
}
