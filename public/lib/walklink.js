// Linking the runs of a walk-in (someone added at the check-in desk without an account) to the account they made later.
// Pure logic, tested in Node.
//
// walklinks/{cid}~{walkId}~{uid} = {cid, compId, walkId, uid, name, email, kids: [{id, nick}], at, status: 'asked' | 'linked' |
//   'declined', by, decidedAt, moved}. The driver asks from My garage; an organizer of the competition decides.
// Linking changes who the walk-in's runs belong to (run.uid), so results, stats, badges and season points all follow.
// The runs, scores and the walk-in's registration stay where they are. moved = what changed, so it can be undone.
import {driverOf} from './season.js';
import {resultChanges} from './driverstats.js';

export const isWalk = uid => /^walk-/.test(String(uid || ''));
export const linkId = (cid, walkId, uid) => `${cid}~${walkId}~${uid}`;
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
// The name as results show it: "Jamie Smith" is "jamie s."; a youth driver's "Mia (Pat L.)" goes by the parent.
const shown = s => { const p = norm(s).split(' '); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0]; };
const owner = display => norm(String(display || '').match(/\(([^()]*)\)\s*$/)?.[1] || display);
const kidNick = display => (/\([^()]*\)\s*$/.test(String(display || '')) ? norm(String(display).replace(/\s*\([^()]*\)\s*$/, '')) : '');

// Walk-ins in final results whose name fits. events: [{contest, date, results}]; newest first.
export function findWalkins(events, name) {
  const want = shown(name), first = want.split(' ')[0]; if (!first) return [];
  return (events || []).flatMap(e => {
    const by = new Map();
    (e.results || []).forEach(d => (d.rows || []).forEach(r => { if (!isWalk(r.uid)) return; const n = owner(r.name);
      if (want.includes(' ') ? n !== want : n.split(' ')[0] !== first) return;
      by.set(r.uid, [...(by.get(r.uid) || []), {cls: d.name, name: r.name, place: r.place, of: d.rows.length}]); }));
    return [...by].map(([walkId, rows]) => ({walkId, cid: e.contest.id, compId: e.contest.compId || '', event: e.contest.name || '', date: e.date || '', rows}));
  }).sort((a, b) => b.date.localeCompare(a.date));
}

// The writes that link (or, with undo, unlink) a walk-in. Returns {ops, moved}; ops go in one batch, then the link itself.
export function linkOps({link, contest, runs = [], scores = [], saved = [], prizes = [], numbers = [], undo = false}) {
  const {cid, walkId, uid} = link, ops = [], M = undo ? link.moved || {} : {runs: {}, prizes: [], numbers: {}};
  const kids = new Map((link.kids || []).filter(k => k?.id && k.nick).map(k => [norm(k.nick), k.id])), seat = {};
  const next = runs.map(r => {
    if (undo ? !(M.runs && r.id in M.runs) || r.uid !== uid : r.uid !== walkId) return r;
    const patch = undo ? {uid: walkId, kidId: M.runs[r.id] || ''} : {uid, kidId: r.kid == null || r.kid === '' ? '' : r.kidId || kids.get(kidNick(r.display)) || ''};
    if (!undo) M.runs[r.id] = r.kidId || '';
    const n = {...r, ...patch}; seat[driverOf(r)] = driverOf(n);
    ops.push({path: `contests/${cid}/runs/${r.id}`, update: patch}); return n;
  });
  resultChanges({contest, runs: next, scores, saved}).forEach(x => ops.push(x.doc ? {path: `contests/${cid}/results/${x.classId}`, set: x.doc} : {path: `contests/${cid}/results/${x.classId}`, del: true}));
  prizes.forEach(p => { if (undo ? !(M.prizes || []).includes(p.id) || p.winner?.uid !== uid : p.winner?.uid !== walkId) return;
    if (!undo) M.prizes.push(p.id); ops.push({path: `contests/${cid}/prizes/${p.id}`, update: {winner: {...p.winner, uid: undo ? walkId : uid}}}); });
  // Car numbers the walk-in holds for the season.
  numbers.forEach(n => { if (undo ? !(M.numbers && n.id in M.numbers) || n.uid !== uid : n.uid !== walkId) return;
    const holder = undo ? M.numbers[n.id] : seat[n.holder] || String(n.holder || '').replace(walkId, uid);
    if (!undo) M.numbers[n.id] = n.holder || ''; ops.push({path: `numbers/${n.id}`, update: {uid: undo ? walkId : uid, holder}}); });
  return {ops, moved: undo ? null : M};
}
