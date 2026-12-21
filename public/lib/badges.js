// Badges a driver unlocks. Pure functions, tested in Node. Everything is worked out from final results (the lines of
// lib/driverstats.js), so nobody hands badges out, and a corrected score can take one back.
import {finished, isClean} from './driverstats.js';

const IS = {roll: /roll\s*-?\s*over/i, gate: /gate\s+(touch|marker)/i, hand: /hand|reposition|vehicle touch|assist/i, lava: /lava/i, bonus: /bonus/i, cleared: /progress|gates? cleared/i};
const btns = (l, k) => (l.buttons || []).filter(b => IS[k].test(b.label) && (k === 'bonus' || k === 'cleared' ? b.pts < 0 : b.pts > 0));
const count = (l, k) => btns(l, k).reduce((t, b) => t + (Number(l.counts?.[b.id]) || 0), 0);
const bottomHalf = l => l.others > 0 && l.place > l.of / 2;

// [id, group, name, how to unlock it, account only (never a youth driver's)]
export const BADGES = [
  ['first', 'Getting started', 'First Crawl', 'Complete your first judged run'],
  ['full', 'Getting started', 'Full Pull', 'Finish a run with no point-out or time-out'],
  ['show', 'Getting started', 'Show Off', 'Enter a truck in Show & Shine', true],
  ['clean', 'Skill', 'Clean Line', 'Finish a run with no penalties'],
  ['spotless', 'Skill', 'Spotless', 'Finish 3 clean runs in a row'],
  ['rubber', 'Skill', 'Rubber Side Down', 'Finish 5 runs in a row without a rollover'],
  ['needle', 'Skill', 'Threading the Needle', 'Finish 3 runs in a row without a gate touch'],
  ['hands', 'Skill', 'Hands Off', 'Finish 10 runs in a row without a Hand of Judge or other hands-on help'],
  ['lava', 'Skill', 'Lava Proof', 'Go a whole season without touching LAVA!!! (at least 60% of its events)'],
  ['bonus', 'Skill', 'Bonus Hunter', 'Collect 10 bonuses'],
  ['clock', 'Skill', 'Beat the Clock', 'Finish with less than 10 seconds left'],
  ['box', 'Results', 'On the Box', 'Reach your first podium'],
  ['top', 'Results', 'Top of the Rock', 'Win a class'],
  ['hat', 'Results', 'Hat Trick', 'Reach the podium at 3 events in a row'],
  ['photo', 'Results', 'Photo Finish', 'Win on time after tying on points'],
  ['comeback', 'Results', 'Comeback', 'Win a class after finishing in the bottom half at your previous event'],
  ['double', 'Results', 'Double Duty', 'Reach the podium in two classes at one event'],
  ['stable', 'Results', 'Stable of Winners', 'Win with two different trucks'],
  ['bis', 'Results', 'Best in Show', 'Win a Show & Shine scale', true],
  ['champ', 'Results', 'Champion', 'Win a season or series title'],
  ['regular', 'Loyalty', 'Regular', 'Run 5 events'],
  ['trail', 'Loyalty', 'Trail Boss', 'Run 25 events'],
  ['keeper', 'Loyalty', 'Gatekeeper', 'Clear 100 gates, then 500, then 1,000'],
  ['iron', 'Loyalty', 'Iron Crawler', 'Run every event in a season (3 events or more)'],
  ['faithful', 'Loyalty', 'Old Faithful', 'Run 10 events with the same truck'],
  ['seat', 'Community', 'In the Hot Seat', 'Judge your first run', true],
  ['gavel', 'Community', 'Gavel', 'Judge 25 runs', true]
].map(([id, group, name, how, account = false]) => ({id, group, name, how, account}));
export const KEEPER = [100, 500, 1000];

// Adds what badges need to know about the rest of the class: of = runs in it, tieWin = won on time after a points tie.
export function badgeLines(lines, events) {
  const docs = new Map((events || []).flatMap(e => (e.results || []).map(d => [e.contest.id + '|' + d.classId, d])));
  return lines.map(l => { const rows = docs.get(l.cid + '|' + l.classId)?.rows || [];
    return {...l, of: rows.length, tieWin: l.place === 1 && rows.some(r => r.driver !== l.driver && r.total === l.total && (r.timeMs ?? Infinity) > (l.timeMs ?? Infinity))}; });
}

// One driver's badges. lines: their badgeLines, oldest first. titles: orgs.js titlesOf. seasons: {id: {over, held: [event
// ids already run]}}. shine: [{cid, event, date, win}]. judged: [{cid, event, date, n}], oldest first.
// Each comes back with {got, n, of, at: {event, date} | null, level}: n of `of` is the progress while it's locked.
export function driverBadges({lines = [], titles = [], seasons = {}, shine = [], judged = [], self = true}) {
  const at = l => l ? {event: l.event, date: l.date} : null, R = {};
  const once = (id, l) => { R[id] = {n: l ? 1 : 0, of: 1, at: at(l)}; };
  // The nth line (or event) that counts unlocks it.
  const nth = (id, list, of, size = () => 1) => { let n = 0, hit = null; for (const l of list) { n += size(l); if (n >= of && !hit) hit = l; } R[id] = {n: Math.min(n, of), of, at: at(hit), sum: n}; };
  // n in a row; a line that doesn't count either way (null) is passed over.
  const streak = (id, list, of, ok) => { let n = 0, hit = null; for (const l of list) { const v = ok(l); if (v == null) continue; n = v ? n + 1 : 0; if (n >= of && !hit) hit = l; } R[id] = {n: hit ? of : n, of, at: at(hit)}; };
  const without = k => l => btns(l, k).length ? finished(l) && !count(l, k) : null;
  const E = []; lines.forEach(l => { const e = E.find(x => x.cid === l.cid); if (e) e.lines.push(l); else E.push({cid: l.cid, event: l.event, date: l.date, lines: [l]}); });
  const wins = lines.filter(l => l.place === 1), pod = l => l.place <= 3;

  once('first', lines[0]); once('full', lines.find(finished)); once('show', shine[0]);
  once('clean', lines.find(isClean)); streak('spotless', lines, 3, isClean);
  streak('rubber', lines, 5, without('roll')); streak('needle', lines, 3, without('gate')); streak('hands', lines, 10, without('hand'));
  nth('bonus', lines, 10, l => count(l, 'bonus'));
  once('clock', lines.find(l => finished(l) && l.timeMs != null && l.limitMs - l.timeMs >= 0 && l.limitMs - l.timeMs < 10000));
  once('box', lines.find(pod)); once('top', wins[0]); streak('hat', E, 3, e => e.lines.some(pod));
  once('photo', lines.find(l => l.tieWin));
  once('comeback', E.find((e, i) => i && e.lines.some(l => l.place === 1) && E[i - 1].lines.every(bottomHalf)));
  { const most = e => new Set(e.lines.filter(pod).map(l => l.classId)).size, hit = E.find(e => most(e) >= 2); R.double = {n: hit ? 2 : Math.max(0, ...E.map(most)), of: 2, at: at(hit)}; }
  { const seen = new Set(); let hit = null; wins.forEach(l => { if (l.carId) seen.add(l.carId); if (seen.size >= 2 && !hit) hit = l; }); R.stable = {n: Math.min(2, seen.size), of: 2, at: at(hit)}; }
  once('bis', shine.find(s => s.win)); once('champ', [...titles].map(t => ({event: t.scope, date: t.date})).sort((a, b) => a.date.localeCompare(b.date))[0]);
  nth('regular', E, 5); nth('trail', E, 25);
  { const T = {}; let hit = null; E.forEach(e => new Set(e.lines.map(l => l.carId).filter(Boolean)).forEach(c => { T[c] = (T[c] || 0) + 1; if (T[c] >= 10 && !hit) hit = e; })); R.faithful = {n: Math.min(10, Math.max(0, ...Object.values(T))), of: 10, at: at(hit)}; }
  // Gatekeeper goes up in levels; the date is the latest level's.
  { nth('keeper', lines, KEEPER[0], l => count(l, 'cleared')); const sum = R.keeper.sum, level = KEEPER.filter(k => sum >= k).length;
    if (level) nth('keeper', lines, KEEPER[level - 1], l => count(l, 'cleared'));
    R.keeper = {n: sum, of: KEEPER[Math.min(level, KEEPER.length - 1)], at: R.keeper.at, level}; }
  // Whole-season badges: decided when the season is over; until then they show how the running season is going.
  { let iron = null, lava = null, ironNow = null, lavaNow = null;
    Object.values(seasons).forEach(s => {
      const mine = E.filter(e => s.held.includes(e.cid) && !e.lines[0].fun), ran = mine.length, last = mine.at(-1), inS = mine.flatMap(e => e.lines), need = Math.ceil(s.held.length * 0.6);
      if (!ran) return;
      const safe = inS.some(l => btns(l, 'lava').length) && !inS.some(l => count(l, 'lava'));
      if (s.over && s.held.length >= 3) { if (ran === s.held.length) iron = iron || last; if (safe && ran >= need) lava = lava || last; }
      if (!s.over) { ironNow = {n: ran, of: s.held.length}; if (safe) lavaNow = {n: ran, of: need}; }
    });
    const season = (id, hit, now, note) => { R[id] = hit ? {n: 1, of: 1, at: at(hit)} : {n: 0, of: 1, at: null, note: now ? note(now) : ''}; };
    season('iron', iron, ironNow, x => `This season: ${x.n} of ${x.of} event${x.of === 1 ? '' : 's'} so far`); season('lava', lava, lavaNow, () => 'This season: no LAVA!!! so far'); }
  once('seat', judged.find(j => j.n > 0)); nth('gavel', judged, 25, j => j.n);

  return BADGES.filter(b => self || !b.account).map(b => { const r = R[b.id]; return {...b, ...r, got: !!r.at, level: r.level || (r.at ? 1 : 0)}; });
}

// What changed since the driver last looked. seen: {badgeId: level}. Returns {fresh: [ids], lost: [ids], seen}.
export function badgeNews(badges, seen) {
  const now = Object.fromEntries(badges.filter(b => b.got).map(b => [b.id, b.level])), had = seen || {};
  return {fresh: Object.keys(now).filter(id => now[id] > (had[id] || 0)), lost: badges.filter(b => (had[b.id] || 0) > (now[b.id] || 0)).map(b => b.id), seen: now};
}
