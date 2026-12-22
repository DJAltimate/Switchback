// Managing rulesets: versions, what changed, and what an event would get. Pure logic, tested in Node.
//
// Two kinds, both the same shape as RULESETS in rulesets.js plus {rev, history}:
//   'b:<id>'  standard: the built-in list, with an admin's published changes (standards/{id}) laid over it
//   's:<id>'  saved: a competition's own (rulesets/{id}, compId)
// rev goes up by one each time the scoring changes. history keeps the earlier versions, so an event can tell which of
// its scoring came from its ruleset and which the organizer changed by hand.
// An event keeps its own copy of the scoring plus contest.ruleset = {id: 'b:sorrca-2024', name, version, source, rev, kept}
// (no rev = 1, from before versions were kept; kept = the rev the organizer chose not to take).
import {SKIP_ID} from './gates.js';
const FIELDS = [
  ['scoreButtons', 'scoreButtons'], ['timeLimitSec', 'timeLimitSec'], ['pointOut', 'pointOut'], ['dnfScore', 'dnfScore'],
  ['timeoutRule', 'timeoutRule'], ['timePenalty', 'timePenalty'], ['summary', 'scoringSummary']];   // [ruleset field, event field]
export const revOf = r => Number(r?.rev) || 1;
const num = v => (v === null || v === undefined || v === '' ? null : Number(v));

// The scoring part of a ruleset, in one fixed form.
export const scoringOf = r => ({
  scoreButtons: (r?.scoreButtons || []).map(b => ({id: String(b.id), label: String(b.label || ''), pts: Number(b.pts) || 0})),
  timeLimitSec: Number(r?.timeLimitSec) || 0, pointOut: Number(r?.pointOut) || 0, dnfScore: num(r?.dnfScore),
  timeoutRule: r?.timeoutRule === 'dnf' ? 'dnf' : 'penalty', timePenalty: Number(r?.timePenalty) || 0, summary: String(r?.summary || '')});
// The skipped-gate line gate-by-gate scoring adds to an event (lib/gates.js) is the event's own, not a change to its ruleset.
export const eventScoring = e => scoringOf({...e, scoreButtons: (e?.scoreButtons || []).filter(b => b.id !== SKIP_ID), summary: e?.scoringSummary});
const text = (f, v) => (f === 'scoreButtons' ? JSON.stringify(v.map(b => [b.id, b.label.trim(), b.pts])) : String(v ?? '').replace(/\r\n?/g, '\n').trim());
const differs = (f, a, b) => text(f, a[f]) !== text(f, b[f]);
export const sameScoring = (a, b) => { const x = scoringOf(a), y = scoringOf(b); return FIELDS.every(([f]) => !differs(f, x, y)); };

const pts = n => (n > 0 ? '+' : n < 0 ? '\u2212' : '') + Math.abs(n);
export const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const outText = n => (n ? String(n) : 'off'), dnfText = n => (n === null ? 'actual points' : String(n));
// What changed from a to b in one field, in words an organizer reads.
function fieldDiff(f, a, b) {
  if (!differs(f, a, b)) return [];
  if (f === 'timeLimitSec') return [`Time limit ${clock(a[f])} \u2192 ${clock(b[f])}`];
  if (f === 'pointOut') return [`Point out ${outText(a[f])} \u2192 ${outText(b[f])}`];
  if (f === 'dnfScore') return [`DNF score ${dnfText(a[f])} \u2192 ${dnfText(b[f])}`];
  if (f === 'timeoutRule') return [b[f] === 'dnf' ? 'Running out of time is now a DNF' : 'Running out of time now adds penalty points'];
  if (f === 'timePenalty') return [`Out-of-time penalty ${a[f]} \u2192 ${b[f]}`];
  if (f === 'summary') return ['How scoring works: text edited'];
  const out = [], was = new Map(a.scoreButtons.map(x => [x.id, x])), now = new Set(b.scoreButtons.map(x => x.id));
  b.scoreButtons.forEach(x => { const o = was.get(x.id);
    if (!o) return out.push(`New: ${x.label} ${pts(x.pts)}`);
    if (o.label.trim() !== x.label.trim()) out.push(`\u201c${o.label}\u201d is now \u201c${x.label}\u201d`);
    if (o.pts !== x.pts) out.push(`${x.label} ${pts(o.pts)} \u2192 ${pts(x.pts)}`); });
  a.scoreButtons.forEach(x => { if (!now.has(x.id)) out.push(`Removed: ${x.label}`); });
  return out.length ? out : ['Scoring buttons in a new order'];
}
export function scoringDiff(a, b) { const x = scoringOf(a), y = scoringOf(b); return FIELDS.flatMap(([f]) => fieldDiff(f, x, y)); }

// The standard list: built-ins in their own order, then any an admin added, by name.
export function mergeStandards(builtins, docs) {
  const by = new Map((docs || []).map(d => [d.id, d])), ids = new Set(builtins.map(r => r.id));
  return [...builtins.map(r => ({...r, ...(by.get(r.id) || {})})), ...(docs || []).filter(d => !ids.has(d.id) && d.name && d.scoreButtons).sort((a, b) => a.name.localeCompare(b.name))];
}
// A standard ruleset's rulebook is due a look when nobody has checked it for about six months.
export const checkDue = (r, nowMs) => !r.own && !r.retired && (!r.checked || nowMs - Date.parse(r.checked + 'T12:00:00Z') > 183 * 864e5);

// Checks a form's values. Returns the clean ruleset fields, or a string saying what's wrong.
export function cleanRuleset(d) {
  const name = String(d.name || '').trim().slice(0, 60), s = scoringOf(d);
  if (!name) return 'Give the ruleset a name.';
  if (!s.scoreButtons.length) return 'Add at least one scoring button.';
  if (s.scoreButtons.some(b => !b.label.trim())) return 'Every scoring button needs a name.';
  if (new Set(s.scoreButtons.map(b => b.id)).size !== s.scoreButtons.length) return 'Two scoring buttons share an id. Remove one and add it again.';
  if ([...s.scoreButtons.map(b => b.pts), s.timeLimitSec, s.pointOut, s.timePenalty, s.dnfScore ?? 0].some(n => !Number.isFinite(n))) return 'Points and limits must be numbers.';
  if (s.timeLimitSec < 10) return 'Set a time limit of at least 10 seconds.';
  if (s.pointOut < 0 || s.timePenalty < 0) return 'Point out and the out-of-time penalty can\u2019t be negative.';
  if (s.timeoutRule === 'dnf' && s.dnfScore === null) return 'Running out of time counts as a DNF, so set a DNF score.';
  return {name, version: String(d.version || '').trim().slice(0, 60), source: String(d.source || '').trim().slice(0, 500), scale: String(d.scale || '').trim().slice(0, 80),
    ...s, scoreButtons: s.scoreButtons.map(b => ({...b, label: b.label.trim().slice(0, 60)})), summary: s.summary.slice(0, 8000)};
}
// What to store when `next` (clean fields) replaces `cur`: the new values, rev and history. cur = null for a new one.
export function nextVersion(cur, next, at) {
  if (!cur) return {...next, rev: 1, history: [], updatedAt: at};
  const changed = !sameScoring(cur, next), renamed = (cur.version || '') !== (next.version || ''), history = cur.history || [];
  return {...next, rev: revOf(cur) + (changed ? 1 : 0), updatedAt: at,
    history: changed || renamed ? [...history, {rev: revOf(cur), version: cur.version || '', at, ...scoringOf(cur)}].slice(-20) : history};
}
const versionAt = (r, rev) => (rev === revOf(r) ? r : [...(r.history || [])].reverse().find(h => revOf(h) === rev) || null);

export const stampOf = (ref, r) => ({id: ref, name: r.name, version: r.version || '', source: r.source || r.site || '', rev: revOf(r), kept: 0});
// Everything an event takes from a ruleset when it's applied.
export function rulesetPatch(ref, r) { const s = scoringOf(r); return {...Object.fromEntries(FIELDS.map(([f, k]) => [k, s[f]])), ruleset: stampOf(ref, r)}; }

// The changes for pushdown.js that bring an event from the version it has to the current one. Only what the ruleset
// itself changed is offered: a field it left alone keeps whatever the organizer set by hand on the event.
export function rulesetChanges(ref, r) {
  const now = scoringOf(r), uses = e => e?.ruleset?.id === ref, base = e => { const v = versionAt(r, revOf(e.ruleset)); return v && scoringOf(v); };
  return FIELDS.map(([f, k]) => ({id: 'rs:' + f, to: text(f, now[f]),
    label: e => fieldDiff(f, eventScoring(e), now).join(', '),
    from: e => { const b = base(e); return b ? text(f, b[f]) : undefined; },
    get: e => { if (!uses(e) || revOf(e.ruleset) >= revOf(r)) return undefined; const b = base(e); return b && !differs(f, b, now) ? undefined : text(f, eventScoring(e)[f]); },
    set: e => ({[k]: f === 'scoreButtons' ? [...now[f], ...(e?.scoreButtons || []).filter(b => b.id === SKIP_ID)] : now[f], ruleset: stampOf(ref, r)})}));
}
// Did the organizer already say no to this version?
export const declined = (e, r) => Number(e?.ruleset?.kept) === revOf(r);
