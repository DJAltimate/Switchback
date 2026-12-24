// Truck brands, models and scales for My garage, sorting, and matching the old free-text "make and model" to the list.
// Pure logic, tested in Node.
//
// A truck in the garage is saved as:
//   brand  a brand from BRANDS spelled exactly as here, a brand the driver typed, OTHER (brand unknown) or CUSTOM
//   kit    the model spelled exactly as in the list, the model the driver typed, or, for CUSTOM, the chassis used
//   typed  true when the brand or model isn't from the list (or it's a custom build)
//   body   optional body or version ("Bronco", "Sendero")
//   scale  always saved on the truck, also when the model fills it in
//   model  all of it as one line of text ("Axial SCX24 Bronco"), for showing it; on trucks saved before the list
//          existed this is all there is, and brand is missing until the driver confirms the match.
export const SCALES = ['1/32', '1/30', '1/24', '1/18', '1/12', '1/10', '1/8', '1/7', '1/6', 'Other'];
export const OTHER = 'Other', CUSTOM = 'Custom Build';

// brand: {scale: [current models, older models]}. To add a model, put it here; nothing else needs to change.
// Researched 2026-12-21 (sources in the garage plan). A name that comes in two sizes carries its size.
const LIST = {
  'Axial': {'1/6': ['SCX6'], '1/8': ['AXP8 Gilamon'], '1/10': ['RBX10 Ryft|SCX10 III|UTB10 Capra', 'RR10 Bomber|SCX10|SCX10 II|SCX10 Pro|Wraith|Yeti'], '1/18': ['UTB18 Capra', 'Yeti Jr.'], '1/24': ['SCX24', 'AX24'], '1/30': ['SCX30']},
  'Carisma': {'1/10': ['SCA-1E'], '1/24': ['MSA-1E']},
  'Cross RC': {'1/7': ['UT4 Pro'], '1/8': ['EMO X|EMO X2|EMO X3|EMO X4|EMO X5|EMO X6|EMO X7|EMO XL2|EMO XL3|EMO XL4'], '1/10': ['AT4|AT4V|FR4|JT4|NT4|PG4|SG4|SP4|SU4|XT4']},
  'Element RC': {'1/10': ['Enduro|Enduro Comp Fox', 'Enduro Gatekeeper'], '1/12': ['Enduro12'], '1/24': ['Enduro24']},
  'FairRC': {'1/10': ['FCX10 Mod'], '1/18': ['CR18P Mod|FCX18 II Mod|FCX18S Mod'], '1/24': ['FCX24M Mod|FCX24S Mod']},
  'FMS': {'1/10': ['Canyon RS|FCX10|FCX10 OVR|FCX10 Pro'], '1/18': ['FCX18 II|FCX18S', 'FCX18'], '1/24': ['FCX24M|FCX24S', 'FCX24']},
  'Furitek': {'1/18': ['Cayman Pro V2|FX118 Fury Wagon|Terra Comp|TerraX Active Pro|Titan Buggy 18'], '1/24': ['Cayman Pro 4x4|Cayman Pro 6x6|Titan U4 Ultimate 24'], '1/30': ['Krawl 30|Rogue 6x6|Titan Buggy 30']},
  'Hobby Plus': {'1/18': ['CR18P|CR18P Arktos 6x6|CR18P EVO|CR18P EVO 2|CR18P EVO Pro|CR18P Pro|CR18P Terranaut 8x8', 'CR18'], '1/24': ['', 'CR24']},
  'HPI Racing': {'1/10': ['Venture', 'Crawler King|Venture FJ Cruiser'], '1/18': ['Venture18|Venture18 CC|Venture18 U4']},
  'RC4WD': {'1/10': ['Bully II|C2X|Gelande II|Miller Motorsports Pro Rock Racer|Trail Finder 2|Trail Finder 2 LWB'], '1/18': ['Gelande II (1/18)'], '1/24': ['', 'Trail Finder 2 (1/24)']},
  'Redcat Racing': {'1/6': ['Vertex-6'], '1/10': ['Ascent|Ascent Fusion|Everest-10|Everest Gen7|Gen9 Scout 800A|Ridgerock|Vertex-10|Vertex-10W', 'Gen8 Scout II|Wendigo'], '1/16': ['', 'Everest-16'], '1/18': ['Ascent-18|Ascent-18 Apex'], '1/32': ['Ascent-32']},
  'Rlaarlo': {'1/7': ['JK07 Pro|MK-07|TK-07|UM07 Unimog']},
  'Traxxas': {'1/10': ['TRX-4|TRX-4 High Trail|TRX-4 Sport|TRX-6'], '1/18': ['TRX-4M|TRX-4M High Trail|TRX-4MT|TXC-4M']},
  'UDI RC': {'1/18': ['Bharal|UCX18 Land Cruiser'], '1/24': ['Snow Leopard|UCX24']},
  'Vanquish': {'1/10': ['H10 Optic|H10 Origin|URB Moonbuggy|VRD Carbon|VRD Mullet|VRD Stance|VS4-10 Builders Kit|VS4-10 Origin|VS4-10 Phoenix', 'VS4-10 Fordyce|VS4-10 Pro|VS4-10 Ultra']},
};
const byText = (a, b) => String(a).localeCompare(String(b), 'en', {numeric: true, sensitivity: 'base'});
export const BRANDS = Object.keys(LIST).sort(byText);
const MODELS = {};
for (const b of BRANDS) MODELS[b] = Object.entries(LIST[b]).flatMap(([scale, two]) => two.flatMap((l, old) => l.split('|').filter(Boolean).map(name => ({name, scale, older: !!old})))).sort((x, y) => byText(x.name, y.name));
export const modelsOf = brand => MODELS[brand] || [];
export const findModel = (brand, kit) => modelsOf(brand).find(m => m.name === kit) || null;
export const isBrand = b => !!MODELS[b];

// The one-line text for a truck.
export function truckText({brand, kit, body}) {
  if (brand === CUSTOM) return [`${CUSTOM}${kit ? ` (${kit} chassis)` : ''}`, body].filter(Boolean).join(' ');
  return [brand === OTHER ? '' : brand, kit, body].filter(Boolean).join(' ');
}
// A truck saved as an Ascent-18 with "Apex" typed as its version, from before the Apex was in the list, is an Ascent-18 Apex.
export function listModel(c) {
  if (c?.brand !== 'Redcat Racing' || c.kit !== 'Ascent-18' || !/\bapex\b/i.test(c.body || '')) return c;
  return {...c, kit: 'Ascent-18 Apex', body: c.body.replace(/\bapex\b/i, ' ').replace(/\s+/g, ' ').trim()};
}
const tidy = (s, n) => String(s || '').trim().replace(/\s+/g, ' ').slice(0, n);

// What to save, from the form's (or a match's) choices. A typed brand or model that is on the list is saved with the
// list's spelling. A listed model brings its scale unless keepScale is given (the driver said theirs is different).
export function truckFields({brand, kit, body, scale, keepScale}) {
  const same = (a, b) => compact(a) === compact(b) && !!compact(a);
  let b = tidy(brand, 40), k = tidy(kit, 60);
  b = BRANDS.find(x => same(x, b)) || b;
  k = modelsOf(b).find(m => same(m.name, k))?.name || k;
  const now = listModel({brand: b, kit: k, body: tidy(body, 60)}); k = now.kit;
  const known = findModel(b, k), d = {brand: b, kit: k, body: now.body, typed: !known, scale: keepScale || known?.scale || scale || ''};
  return {...d, model: truckText(d)};
}

// ---- matching the old text ----
const compact = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const BRAND_WORDS = {'Axial': ['axial', 'axialracing'], 'Carisma': ['carisma'], 'Cross RC': ['crossrc'], 'Element RC': ['elementrc', 'element', 'teamassociatedelement'], 'FairRC': ['fairrc'], 'FMS': ['fms'], 'Furitek': ['furitek'],
  'Hobby Plus': ['hobbyplus'], 'HPI Racing': ['hpiracing', 'hpi'], 'RC4WD': ['rc4wd'], 'Redcat Racing': ['redcatracing', 'redcat'], 'Rlaarlo': ['rlaarlo'], 'Traxxas': ['traxxas', 'traxxis', 'traxas'], 'UDI RC': ['udirc', 'udi'], 'Vanquish': ['vanquishproducts', 'vanquish']};
// Other ways people write a model. One word can mean two sizes ("Capra"): the scale then decides.
const ALSO = {'SCX10 II': ['scx102'], 'SCX10 III': ['scx103'], 'AXP8 Gilamon': ['axp8', 'gilamon'], 'RBX10 Ryft': ['rbx10', 'ryft'], 'RR10 Bomber': ['rr10', 'bomber'], 'UTB10 Capra': ['utb10', 'capra'], 'UTB18 Capra': ['utb18', 'capra'],
  'FX118 Fury Wagon': ['fx118', 'furywagon'], 'Krawl 30': ['krawl'], 'Gelande II (1/18)': ['gelandeii', 'gelande2', 'gelande'], 'Gelande II': ['gelande2', 'gelande'], 'Trail Finder 2': ['tf2'], 'Trail Finder 2 (1/24)': ['trailfinder2', 'tf2'], 'Trail Finder 2 LWB': ['tf2lwb'],
  'Ascent-18 Apex': ['ascentapex', 'apex'], 'Everest Gen7': ['gen7'], 'Gen8 Scout II': ['gen8'], 'Gen9 Scout 800A': ['gen9'], 'UM07 Unimog': ['um07'], 'JK07 Pro': ['jk07'], 'VS4-10 Phoenix': ['phoenix'], 'URB Moonbuggy': ['urb', 'moonbuggy'], 'UCX18 Land Cruiser': ['ucx18'],
  'EMO X': ['emox'], 'FCX10 Mod': ['fcx10'], 'CR18P Mod': ['cr18p'], 'FCX18 II Mod': ['fcx18ii', 'fcx182'], 'FCX18S Mod': ['fcx18s'], 'FCX24M Mod': ['fcx24m'], 'FCX24S Mod': ['fcx24s'], 'FCX18 II': ['fcx182']};
// These words only mean the model when the brand is written too ("Venture", "Pro Rock Racer"...).
const NEEDS_BRAND = new Set(['venture', 'ascent', 'ascentapex', 'apex', 'phoenix', 'bomber', 'gen7', 'gen8', 'gen9', 'urb', 'bharal', 'snowleopard', 'wraith', 'yeti', 'enduro', 'krawl']);
// A size written in the text: "1/24", "1:24", "1/24th scale".
const SIZE = /(?:^|[\s(,-])1\s?[/:]\s?(\d{1,2})(?:st|nd|rd|th)?\b\)?(?:[\s-]*scale\b)?/i;
export function matchTruck(text, scale = '') {
  const raw = tidy(text, 60); if (!raw) return null;
  const sz = raw.match(SIZE), said = sz ? '1/' + sz[1] : '', want = scale || said;
  const words = (sz ? raw.replace(SIZE, ' ') : raw).split(/\s+/).filter(Boolean);
  // Letters-and-digits pieces, each knowing which word it is in, so "SCX-10 III", "scx10iii" and "SCX10-III" all match.
  const bits = words.flatMap((w, i) => w.split(/[^A-Za-z0-9]+/).filter(Boolean).map(t => ({t: t.toLowerCase(), i})));
  const find = (key, skip) => { for (let a = 0; a < bits.length; a++) { let s = ''; for (let b = a; b < bits.length; b++) { if (skip.has(b)) break; s += bits[b].t; if (s === key) return {a, b}; if (!key.startsWith(s)) break; } } return null; };
  const used = new Set(), use = h => { for (let j = h.a; j <= h.b; j++) used.add(j); };
  let brand = '', bh = null;
  for (const b of BRANDS) for (const w of BRAND_WORDS[b]) { const h = find(w, used); if (h && (!bh || h.a < bh.a || (h.a === bh.a && h.b > bh.b))) { bh = h; brand = b; } }
  if (bh) use(bh);
  let hits = [];
  for (const b of brand ? [brand] : BRANDS) for (const m of modelsOf(b)) for (const key of new Set([compact(m.name), ...(ALSO[m.name] || [])])) {
    if (!brand && (NEEDS_BRAND.has(key) || b === 'FairRC')) continue;
    const h = find(key, used); if (h) hits.push({b, m, h, n: key.length}); }
  const top = Math.max(0, ...hits.map(x => x.n)); hits = hits.filter(x => x.n === top);
  let hit = hits.filter(x => x.m.scale === want)[0] || (new Set(hits.map(x => x.m.name)).size === 1 ? hits[0] : hits.find(x => compact(x.m.name).length === top)) || null;
  const rest = () => words.filter((w, i) => { const mine = bits.map((x, j) => [x, j]).filter(([x]) => x.i === i); return !mine.length ? false : mine.some(([, j]) => !used.has(j)); }).join(' ').replace(/^[\s,/-]+|[\s,/-]+$/g, '');
  if (hit) { use(hit.h); return {...listModel({brand: hit.b, kit: hit.m.name, body: rest()}), scale: hit.m.scale, listScale: hit.m.scale, sure: true}; }
  if (brand) return {brand, kit: rest(), body: '', scale: want, listScale: '', sure: false};
  return {brand: OTHER, kit: raw, body: '', scale: want, listScale: '', sure: false};
}
// A truck still waiting for its driver to confirm the match (or null).
export const pendingMatch = c => (!c || c.brand || !String(c.model || '').trim() ? null : matchTruck(c.model, c.scale));

// Which listed model a truck is, however it was saved: {brand, kit}, each '' when it can't be told. A custom build goes by its chassis.
export function truckModel(c) {
  if (findModel(c?.brand, c?.kit)) { const {brand, kit} = listModel(c); return {brand, kit}; }
  const own = isBrand(c?.brand) ? c.brand : '', text = c?.brand === CUSTOM ? [c.kit, c.body].filter(Boolean).join(' ') : c?.model || truckText(c || {});
  const m = matchTruck(text, c?.scale) || {}, brand = own || (isBrand(m.brand) ? m.brand : '');
  return {brand, kit: m.sure && m.brand === brand ? m.kit : ''};
}

// ---- sorting ----
export const SORTS = [['model', 'Scale, brand, model'], ['num', 'Car number'], ['name', 'Name']];
// The heading a truck goes under: its scale, or Other for a size that isn't in the list, or '' when not set.
export const scaleGroup = s => (!s ? '' : SCALES.includes(s) ? s : OTHER);
const rank = s => { const g = scaleGroup(s); return g ? SCALES.indexOf(g) : SCALES.length; };
// cars → [{scale, cars}] with "group by scale" on, or one group {scale: null, cars} with it off.
// Turning the order around (desc) flips the scales only when sorting by scale; Other, no scale, no number stay last.
export function sortTrucks(cars, {by = 'model', desc = false, group = true} = {}, numOf = c => c.number) {
  const dir = desc ? -1 : 1, last = SCALES.indexOf(OTHER);
  const scaleCmp = (a, b, d) => { const x = rank(a.scale), y = rank(b.scale); return x >= last || y >= last ? x - y : (x - y) * d; };
  const parts = c => { if (c.brand) return c; const m = matchTruck(c.model, c.scale); return m || {brand: '', kit: '', body: ''}; };
  const P = new Map((cars || []).map(c => [c, parts(c)]));
  const brandRank = b => (!b ? 3 : b === CUSTOM ? 2 : b === OTHER ? 1 : 0);
  const model = (a, b) => { const x = P.get(a), y = P.get(b); return brandRank(x.brand) - brandRank(y.brand) || byText(x.brand, y.brand) || byText(x.kit || '', y.kit || '') || byText(x.body || '', y.body || '') || byText(a.name, b.name); };
  const num = (a, b) => { const x = Number(numOf(a)) || 0, y = Number(numOf(b)) || 0; return !x || !y ? (y ? 1 : 0) - (x ? 1 : 0) : (x - y) * dir; };
  const cmp = by === 'num' ? (a, b) => num(a, b) || byText(a.name, b.name) : by === 'name' ? (a, b) => byText(a.name, b.name) * dir : (a, b) => scaleCmp(a, b, dir) || model(a, b);
  const list = [...(cars || [])].sort(cmp);
  if (!group) return list.length ? [{scale: null, cars: list}] : [];
  const out = [];
  [...list].sort((a, b) => scaleCmp(a, b, by === 'model' ? dir : 1)).forEach(c => { const g = scaleGroup(c.scale), l = out[out.length - 1]; if (l && l.scale === g) l.cars.push(c); else out.push({scale: g, cars: [c]}); });
  return out;
}
