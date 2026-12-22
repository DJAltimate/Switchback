// Ruleset screens: Admin > Rulesets (the standard list every organizer can start from) and the Rulesets card on a
// competition's page (the organizer's own). Versions and comparisons: lib/rulesetops.js.
//   standards/{id}       an admin's published version, laid over the built-in list in lib/rulesets.js
//   rulesetDrafts/{id}   an unpublished edit (admins only)
//   rulesets/{id}        a competition's own rulesets (compId)
import {RULESETS} from './lib/rulesets.js';
import {ask} from './lib/ask.js';
import {eventDays} from './lib/regwindow.js';
import {pushRows} from './lib/pushdown.js';
import {mergeStandards, scoringOf, scoringDiff, cleanRuleset, nextVersion, rulesetPatch, rulesetChanges, checkDue, declined, revOf, clock} from './lib/rulesetops.js';
let G = {}, STD = mergeStandards(RULESETS, []), DRAFTS = [], OWN = {}, LOOSE = [];
let E = null;        // the open form: {compId ('' = standard), id, cur (what's saved now, or null), d (typed values), draft}
let redraw = null;   // redraws whichever screen is open
const $ = s => document.querySelector(s), esc = s => G.esc(s);
const rand = () => Math.random().toString(36).slice(2, 8), today = () => new Date().toLocaleDateString('en-CA');
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'ruleset';
const day = s => new Date(s + 'T12:00:00').toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'});
const pts = n => (n > 0 ? '+' : n < 0 ? '\u2212' : '') + Math.abs(n), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// G: {db, esc, toast, contests, comp(id), push(compId, kind, changes, only), pushCard(c, kind)}
export function initRulesets(deps) { G = deps; }
export const standards = () => STD.filter(r => !r.retired);
export function watchStandards(cb) { return G.db().watch('standards', l => { STD = mergeStandards(RULESETS, l || []); cb?.(); }); }
export function watchOwn(compId, cb) { return G.db().watchWhere('rulesets', 'compId', compId, l => { OWN[compId] = (l || []).sort((a, b) => String(a.name).localeCompare(String(b.name))); cb?.(); }); }
export const ownRulesets = compId => OWN[compId] || [];
// 'b:<standard id>' or 's:<saved id>' (a retired standard is still found, for events that use it).
export const findRuleset = (ref, compId) => (String(ref).startsWith('b:') ? STD.find(r => r.id === ref.slice(2)) : ownRulesets(compId).find(r => r.id === String(ref).slice(2))) || null;
// A new event's scoring, from the competition's default ruleset (null = none set, or it's gone).
export async function defaultScoring(c) {
  const ref = c?.defaultRuleset; if (!ref) return null;
  try {
    let r;
    if (ref.startsWith('b:')) { const id = ref.slice(2), doc = await G.db().get('standards/' + id); r = mergeStandards(RULESETS, doc ? [doc] : []).find(x => x.id === id); }
    else { r = await G.db().get('rulesets/' + ref.slice(2)); if (r?.compId !== c.id) r = null; }
    return r ? rulesetPatch(ref, r) : null;
  } catch (e) { return null; }
}

const upcoming = compId => (G.contests() || []).filter(e => { const end = eventDays(e).end; return (!compId || e.compId === compId) && (!end || end >= today()); });
const usedBy = (ref, compId) => upcoming(compId).filter(e => e.ruleset?.id === ref);
const behind = (ref, r, compId) => { const l = usedBy(ref, compId).filter(e => !declined(e, r)); return l.length ? pushRows(l, rulesetChanges(ref, r)).filter(x => x.todo.length) : []; };
const factsLine = r => { const s = scoringOf(r); return `${plural(s.scoreButtons.length, 'scoring button')} \u00b7 ${clock(s.timeLimitSec)} limit \u00b7 ${s.pointOut ? 'out at ' + s.pointOut : 'no point out'}`; };
function detailsHTML(r) {
  const s = scoringOf(r);
  return `<div class="rsview">${s.scoreButtons.map(b => `<div class="row rsline"><span class="grow">${esc(b.label)}</span><b>${pts(b.pts)}</b></div>`).join('')}
    <p class="sub">Time limit ${clock(s.timeLimitSec)}. Running out of time ${s.timeoutRule === 'dnf' ? 'is a DNF' : `adds ${s.timePenalty}`}. ${s.pointOut ? `Point out at ${s.pointOut}` : 'No point out'}. DNF score: ${s.dnfScore === null ? 'the actual points' : `${s.dnfScore} plus awards earned`}.</p>
    ${s.summary ? `<div class="rules">${esc(s.summary)}</div>` : ''}${/^https?:/.test(r.source || r.site || '') ? `<p><a href="${esc(r.source || r.site)}" target="_blank" rel="noopener">Rulebook</a></p>` : ''}</div>`;
}
const diffHTML = (a, b) => scoringDiff(a, b).map(x => `<li>${esc(x)}</li>`).join('');

// ---------- the form (both screens) ----------
// Redraws from E, not from the form on screen (every redraw first reads that back, which would undo a new or moved row).
const fresh = () => { $('#rsform')?.removeAttribute('id'); redraw?.(); };
function open(compId, id, cur, from, extra = {}) {
  E = {compId, id, cur, d: {version: '', source: '', scale: '', ...from, ...scoringOf(from), ...extra}};
  fresh(); setTimeout(() => $('#rsform')?.scrollIntoView({block: 'start', behavior: 'smooth'}), 30);
}
// Reads what was typed back into the draft, so a live update or a new row never loses it.
export function readRulesetForm() {
  const f = $('#rsform'); if (!E || !f) return;
  f.querySelectorAll('[data-rf]').forEach(i => { E.d[i.dataset.rf] = i.value; });
  E.d.scoreButtons = [...f.querySelectorAll('[data-rb]')].map(row => ({id: row.dataset.rb, label: row.querySelector('.rb-l').value, pts: row.querySelector('.rb-p').value}));
}
function changesHTML() {
  if (!E.cur) return '';
  const l = diffHTML(E.cur, {...E.d}); return `<b>What changes</b>${l ? `<ul>${l}</ul>` : '<p class="sub">Nothing in the scoring yet.</p>'}`;
}
function formHTML() {
  const d = E.d, std = !E.compId, f = (k, label, type = 'text', more = '') => `<label class="f" for="rf-${k}">${label}</label><input id="rf-${k}" type="${type}" data-rf="${k}" value="${esc(d[k] ?? '')}" ${more}>`;
  return `<div class="card" id="rsform"><h3>${E.cur ? 'Edit ' + esc(E.cur.name) : std ? 'New standard ruleset' : 'New ruleset'}</h3>
    ${std ? `<p class="sub">Organizers don\u2019t see any of this until you publish.</p>` : ''}
    ${f('name', 'Name', 'text', 'maxlength="60"')}${std ? f('version', 'Version', 'text', 'maxlength="60" placeholder="2027 season rules"') + f('source', 'Rulebook link', 'url', 'maxlength="500"') + f('scale', 'Made for (scale or type of truck)', 'text', 'maxlength="80"') : ''}
    <label class="f">Scoring buttons</label><p class="sub">Judges see them in this order. Negative points are awards, such as gate progress.</p>
    ${d.scoreButtons.map((b, i) => `<div class="row rsbtn" data-rb="${esc(b.id)}"><span class="rsmove"><button type="button" data-rs="up" data-i="${i}" aria-label="Move ${esc(b.label)} up" ${i ? '' : 'disabled'}>\u25B2</button><button type="button" data-rs="down" data-i="${i}" aria-label="Move ${esc(b.label)} down" ${i < d.scoreButtons.length - 1 ? '' : 'disabled'}>\u25BC</button></span><input type="text" class="grow rb-l" maxlength="60" aria-label="Button name" value="${esc(b.label)}"><input type="text" inputmode="text" class="rb-p" aria-label="Points for ${esc(b.label)}" value="${esc(b.pts)}"><button type="button" class="rm" data-rs="rmbtn" data-i="${i}" aria-label="Remove ${esc(b.label)}">\u2715</button></div>`).join('')}
    <button type="button" class="btn sm" data-rs="addbtn">+ Add scoring button</button>
    ${f('timeLimitSec', 'Run time limit (seconds)', 'number', 'min="10"')}
    <label class="f" for="rf-tr">When time runs out</label><select id="rf-tr" data-rf="timeoutRule"><option value="penalty">Add penalty points</option><option value="dnf" ${d.timeoutRule === 'dnf' ? 'selected' : ''}>Score it as a DNF</option></select>
    ${f('timePenalty', 'Penalty points for running out of time', 'number', 'min="0"')}${f('pointOut', 'Point out: stop the run at this many penalty points (0 = off)', 'number', 'min="0"')}${f('dnfScore', 'DNF score (blank = keep the actual points)', 'number')}
    <label class="f" for="rf-sum">How scoring works (shown to drivers)</label><textarea id="rf-sum" data-rf="summary" rows="7" maxlength="8000">${esc(d.summary || '')}</textarea>
    <div class="note" id="rsdiff" ${E.cur ? '' : 'hidden'}>${changesHTML()}</div>
    <div class="row wrap" style="margin-top:10px">${std ? `<button type="button" class="btn pri" data-rs="publish">Publish</button><button type="button" class="btn" data-rs="savedraft">Save draft</button>${DRAFTS.some(x => x.id === E.id) ? '<button type="button" class="btn warn" data-rs="dropdraft">Discard draft</button>' : ''}` : '<button type="button" class="btn pri" data-rs="saveown">Save ruleset</button>'}<button type="button" class="btn" data-rs="close">Close</button></div></div>`;
}

// ---------- Admin > Rulesets ----------
export function rulesetsAdmin(unsubs) {
  const draw = () => { const el = $('#adm'); if (!el) return; readRulesetForm();
    if (E && !E.compId) { el.innerHTML = formHTML(); return; }
    const news = DRAFTS.filter(d => !STD.some(r => r.id === d.id)), live = STD.filter(r => !r.retired), gone = STD.filter(r => r.retired);
    el.innerHTML = `<p class="sub">The standard rulesets every organizer can start from. Publishing a new version doesn\u2019t change any event: organizers see what\u2019s new and decide.</p>
      <button class="btn pri" data-rs="newstd">+ Add a standard ruleset</button>
      ${news.map(d => `<div class="card"><div class="row"><h3 class="grow">${esc(d.name || 'Unnamed ruleset')}</h3><span class="pill w">draft, not published</span></div><div class="row wrap"><button class="btn sm" data-rs="editstd" data-id="${esc(d.id)}">Edit</button></div></div>`).join('')}
      ${live.map(stdCard).join('')}${gone.length ? `<h2>Retired</h2><p class="sub">Organizers can\u2019t pick these. Events already using one keep it.</p>${gone.map(stdCard).join('')}` : ''}`; };
  E = null; redraw = draw; draw();
  unsubs.push(watchStandards(draw), G.db().watch('rulesetDrafts', l => { DRAFTS = l || []; draw(); }), G.onContests(draw), () => { E = null; if (redraw === draw) redraw = null; });
}
function stdCard(r) {
  const n = usedBy('b:' + r.id).length, due = checkDue(r, Date.now()), hist = [...(r.history || [])].reverse(), id = esc(r.id);
  return `<div class="card"><div class="row"><h3 class="grow">${esc(r.name)}</h3>${DRAFTS.some(d => d.id === r.id) ? '<span class="pill w">draft waiting</span>' : ''}${due ? '<span class="pill w">check due</span>' : ''}</div>
    <p class="sub">${esc(r.version || 'No version name')}<br>${r.own ? 'No outside rulebook to check' : r.checked ? 'Rulebook checked ' + day(r.checked) : 'Rulebook not checked yet'}<br>${n ? `Used by ${plural(n, 'upcoming event')}` : 'Not used by an upcoming event'}</p>
    <details><summary>See the scoring</summary>${detailsHTML(r)}</details>
    ${hist.length ? `<details><summary>History (${plural(hist.length, 'earlier version')})</summary>${hist.map((h, i) => { const l = diffHTML(h, i ? hist[i - 1] : r); return `<div class="rshist"><b>${esc(h.version || 'No version name')}</b> <span class="sub">replaced ${new Date(h.at).toLocaleDateString()}</span>${l ? `<ul>${l}</ul>` : '<p class="sub">Same scoring, new version name.</p>'}<button class="btn sm" data-rs="restore" data-id="${id}" data-at="${h.at}">Edit from this version</button></div>`; }).join('')}</details>` : ''}
    <div class="row wrap"><button class="btn sm" data-rs="editstd" data-id="${id}">Edit</button>${r.own ? '' : `<button class="btn sm" data-rs="checked" data-id="${id}">I checked the rulebook today</button>`}<button class="btn sm ${r.retired ? '' : 'warn'}" data-rs="retire" data-id="${id}" data-v="${r.retired ? '' : '1'}">${r.retired ? 'Bring back' : 'Retire'}</button></div></div>`;
}

// ---------- competition page > Rulesets (organizers) ----------
export function watchForComp(compId, admin, cb) {
  E = null; redraw = cb;
  const offs = [watchStandards(cb), watchOwn(compId, cb), () => { E = null; LOOSE = []; if (redraw === cb) redraw = null; }];
  // Rulesets saved from an event that had no competition yet belong to nobody; an admin can move them in.
  if (admin) offs.push(G.db().watchWhere('rulesets', 'compId', '', l => { LOOSE = l || []; cb(); }));
  return () => offs.forEach(f => f());
}
export function rulesetsCard(c) {
  const own = ownRulesets(c.id), def = c.defaultRuleset || '', cid = esc(c.id);
  const late = [...STD.map(r => ['b:' + r.id, r]), ...own.map(r => ['s:' + r.id, r])].map(([ref, r]) => ({ref, r, rows: behind(ref, r, c.id)})).filter(x => x.rows.length);
  const dflt = ref => (def === ref ? `<button class="btn sm" data-rs="default" data-c="${cid}" data-ref="">Stop using for new events</button>` : `<button class="btn sm" data-rs="default" data-c="${cid}" data-ref="${esc(ref)}">Use for new events</button>`);
  const pill = ref => (def === ref ? '<span class="pill">new events use this</span>' : '');
  return `<div class="card" id="rulesetsadmin"><h3>Rulesets</h3><p class="sub">A ruleset is the scoring: buttons and points, time limit, point out, DNF and how scoring works. Only this competition\u2019s organizers see the ones you save here.</p>
    ${late.map(x => `<div class="note"><b>${esc(x.r.name)} has changed.</b> ${plural(x.rows.length, 'upcoming event')} still ${x.rows.length === 1 ? 'uses' : 'use'} the earlier version. <button class="btn sm" data-rs="review" data-c="${cid}" data-ref="${esc(x.ref)}">Review</button></div>`).join('')}
    ${own.map(r => { const ref = 's:' + r.id, n = usedBy(ref, c.id).length, b = r.base && STD.find(x => 'b:' + x.id === r.base.id), id = esc(r.id);
      return `<div class="rsrow"><div class="row"><b class="grow">${esc(r.name)}</b>${pill(ref)}</div><p class="sub">${factsLine(r)}<br>${r.base ? 'Copied from ' + esc(r.base.name) + ' \u00b7 ' : ''}${n ? `used by ${plural(n, 'upcoming event')}` : 'not used by an upcoming event'}${b && revOf(b) > (Number(r.base.rev) || 1) ? `<br><span class="warnline">${esc(b.name)} has changed since you copied it.</span>` : ''}</p>
        <details><summary>See the scoring</summary>${detailsHTML(r)}</details>
        <div class="row wrap"><button class="btn sm" data-rs="editown" data-c="${cid}" data-id="${id}">Edit</button><button class="btn sm" data-rs="copy" data-c="${cid}" data-ref="${esc(ref)}">Duplicate</button>${dflt(ref)}<button class="btn sm warn" data-rs="delown" data-c="${cid}" data-id="${id}">Delete</button></div></div>`; }).join('') || '<p class="muted">You haven\u2019t saved any rulesets yet. Copy a standard one below, or start from blank.</p>'}
    ${E?.compId === c.id ? '' : `<p><button class="btn" data-rs="newown" data-c="${cid}">+ New ruleset from blank</button></p>`}
    ${LOOSE.length ? `<p class="sub">Saved before events belonged to a competition (only admins see this):</p>${LOOSE.map(r => `<div class="row rsline"><span class="grow">${esc(r.name)}</span><button class="btn sm" data-rs="adopt" data-c="${cid}" data-id="${esc(r.id)}">Move here</button></div>`).join('')}` : ''}
    <details class="rsstd"><summary>Standard rulesets</summary><p class="sub">Copy one to make your own version.</p>${standards().map(r => `<div class="rsrow"><div class="row"><b class="grow">${esc(r.name)}</b>${pill('b:' + r.id)}</div><p class="sub">${esc(r.version || '')}</p><details><summary>See the scoring</summary>${detailsHTML(r)}</details><div class="row wrap"><button class="btn sm" data-rs="copy" data-c="${cid}" data-ref="b:${esc(r.id)}">Copy</button>${dflt('b:' + r.id)}</div></div>`).join('')}</details></div>
    ${E?.compId === c.id ? formHTML() : ''}${G.pushCard(c, 'scoring')}`;
}

// ---------- event Setup ----------
export function rulesetOptions(compId) {
  const opt = (ref, r) => `<option value="${esc(ref)}">${esc(r.name)}${ref[0] === 'b' && r.version ? ' \u00b7 ' + esc(r.version) : ''}</option>`;
  return `<option value="">Choose a ruleset\u2026</option><optgroup label="Standard rulesets">${standards().map(r => opt('b:' + r.id, r)).join('')}</optgroup>
  ${ownRulesets(compId).length ? `<optgroup label="Saved rulesets">${ownRulesets(compId).map(r => opt('s:' + r.id, r)).join('')}</optgroup>` : ''}`;
}
// The event's row (lib/pushdown.js) when its ruleset has a newer version it hasn't taken or declined, else null.
export function newerRuleset(d) {
  const ref = d?.ruleset?.id, r = ref && findRuleset(ref, d.compId || ''); if (!r || declined(d, r)) return null;
  const row = pushRows([d], rulesetChanges(ref, r))[0]; return row.todo.length ? {r, row} : null;
}
export function newerRulesetHTML(d, scored) {
  const n = newerRuleset(d); if (!n) return '';
  if (scored) return `<p class="sub">${esc(n.r.name)} has changed since, but this event has scores, so it keeps its rules.</p>`;
  return `<div class="note" id="rsnewer"><b>${esc(n.r.name)} has a newer version${n.r.version ? ` (${esc(n.r.version)})` : ''}.</b><ul>${n.row.todo.map(c => `<li>${esc(c.label)}</li>`).join('')}</ul>${n.row.edited.length ? '<p class="warnline">You changed some of this by hand here. Updating replaces it.</p>' : ''}<div class="row wrap"><button class="btn sm pri" data-a="rsupdate">Update this event</button><button class="btn sm" data-a="rskeep">Keep what I have</button></div></div>`;
}
// Saves an event's scoring as a ruleset; the same name as one already saved updates that one. Returns {ref, r} or null.
export async function saveScoringAs(d, name, uid) {
  const compId = d.compId || '', old = ownRulesets(compId).find(r => r.name.trim().toLowerCase() === name.trim().toLowerCase());
  const rec = cleanRuleset({...d, version: '', source: '', scale: '', summary: d.scoringSummary, name}); if (typeof rec === 'string') { G.toast(rec); return null; }
  if (old && !confirm(`You already have a ruleset called ${old.name}. Replace its scoring with this event\u2019s?`)) return null;
  const next = nextVersion(old || null, rec, Date.now()), id = old?.id || slug(name) + '-' + rand();
  const doc = old ? next : {...next, compId, createdBy: uid, ts: Date.now()};
  await G.db().set('rulesets/' + id, doc); return {ref: 's:' + id, r: {...old, ...doc, id}};
}

// ---------- clicks ----------
const fail = x => G.toast('Could not save: ' + (x.message || x));
export async function rulesetClick(e) {
  const t = e.target.closest?.('[data-rs]'); if (!t) return;
  const a = t.dataset.rs, db = G.db(), id = t.dataset.id, cid = t.dataset.c; readRulesetForm();
  try {
    if (a === 'close') { E = null; redraw?.(); return; }
    if (['up', 'down', 'rmbtn', 'addbtn'].includes(a)) { const l = E.d.scoreButtons, i = Number(t.dataset.i);
      if (a === 'addbtn') l.push({id: 'b' + rand(), label: '', pts: 1}); else if (a === 'rmbtn') l.splice(i, 1); else { const j = a === 'up' ? i - 1 : i + 1; [l[i], l[j]] = [l[j], l[i]]; }
      fresh(); if (a === 'addbtn') [...document.querySelectorAll('#rsform .rb-l')].pop()?.focus(); return; }
    // Admin: standard rulesets.
    if (a === 'newstd') return open('', '', null, {scoreButtons: [{id: 'b' + rand(), label: 'Gate touch', pts: 10}], timeLimitSec: 360});
    if (a === 'editstd') { const cur = STD.find(r => r.id === id) || null, dr = DRAFTS.find(x => x.id === id); return open('', id, cur, dr || cur); }
    if (a === 'restore') { const cur = STD.find(r => r.id === id), h = cur?.history?.find(x => String(x.at) === t.dataset.at); if (!h) return;
      if (DRAFTS.some(x => x.id === id) && !confirm('Start again from this earlier version? The draft you have waiting is replaced if you save.')) return;
      return open('', id, cur, {...cur, ...h}); }
    if (a === 'savedraft') { const nm = String(E.d.name || '').trim(); if (!nm) return G.toast('Give the ruleset a name.'); const did = E.id || slug(nm) + '-' + rand();
      const {name, version, source, scale} = E.d; await db.set('rulesetDrafts/' + did, {name, version: version || '', source: source || '', scale: scale || '', ...scoringOf(E.d), savedAt: Date.now()}, false); E = null; G.toast('Draft saved. Organizers don\u2019t see it yet.'); redraw?.(); return; }
    if (a === 'dropdraft') { if (!confirm('Discard this draft?')) return; const did = E.id; E = null; await db.del('rulesetDrafts/' + did); redraw?.(); return; }
    if (a === 'publish') { const rec = cleanRuleset(E.d); if (typeof rec === 'string') return G.toast(rec);
      const did = E.id || slug(rec.name) + '-' + rand(), diff = E.cur ? scoringDiff(E.cur, rec) : [];
      if (!confirm(`Publish ${rec.name}${rec.version ? ` (${rec.version})` : ''}?${diff.length ? `\n\n${diff.join('\n')}` : ''}\n\nOrganizers can use it right away. Events don\u2019t change until their organizer updates them.`)) return;
      await db.set('standards/' + did, {...nextVersion(E.cur, rec, Date.now()), ...(E.cur?.own ? {} : {checked: today()})});
      if (DRAFTS.some(x => x.id === did)) await db.del('rulesetDrafts/' + did);
      E = null; G.toast(rec.name + ' published.'); redraw?.(); return; }
    if (a === 'checked') { await db.set('standards/' + id, {checked: today()}); G.toast('Noted.'); return; }
    if (a === 'retire') { const r = STD.find(x => x.id === id); if (t.dataset.v && !confirm(`Retire ${r?.name}? Organizers can\u2019t pick it any more. Events already using it keep it, and you can bring it back.`)) return;
      await db.set('standards/' + id, {retired: !!t.dataset.v}); return; }
    // Organizer: a competition's own rulesets.
    if (a === 'newown') return open(cid, '', null, {name: '', scoreButtons: [{id: 'b' + rand(), label: 'Gate touch', pts: 10}], timeLimitSec: 360});
    if (a === 'editown') { const cur = ownRulesets(cid).find(r => r.id === id); return cur && open(cid, id, cur, cur); }
    if (a === 'copy') { const ref = t.dataset.ref, r = findRuleset(ref, cid); if (!r) return; const std = ref[0] === 'b';
      return open(cid, '', null, {...r, name: `${r.name} ${std ? '(our version)' : 'copy'}`}, {base: std ? {id: ref, name: r.name, rev: revOf(r)} : r.base || null}); }
    if (a === 'saveown') { const rec = cleanRuleset(E.d); if (typeof rec === 'string') return G.toast(rec);
      const {compId, cur} = E, rid = E.id || slug(rec.name) + '-' + rand(), next = nextVersion(cur, rec, Date.now());
      if (ownRulesets(compId).some(r => r.id !== rid && r.name.trim().toLowerCase() === rec.name.toLowerCase())) return G.toast('You already have a ruleset with that name.');
      await db.set('rulesets/' + rid, cur ? next : {...next, compId, ...(E.d.base ? {base: E.d.base} : {}), ts: Date.now()});
      E = null; G.toast('Ruleset saved.'); redraw?.();
      if (cur) await review(compId, 's:' + rid, {...cur, ...next}, true); return; }
    if (a === 'delown') { const r = ownRulesets(cid).find(x => x.id === id); if (!r) return; const n = usedBy('s:' + id, cid).length;
      if (!confirm(`Delete ${r.name}?${n ? ` The ${plural(n, 'upcoming event')} using it keep${n === 1 ? 's' : ''} the scoring.` : ''} This can\u2019t be undone.`)) return;
      await db.del('rulesets/' + id); if (G.comp(cid)?.defaultRuleset === 's:' + id) await db.set('competitions/' + cid, {defaultRuleset: ''}); G.toast('Deleted.'); return; }
    if (a === 'default') { await db.set('competitions/' + cid, {defaultRuleset: t.dataset.ref}); G.toast(t.dataset.ref ? 'New events will start with this scoring.' : 'New events will copy the scoring of your latest event.'); return; }
    if (a === 'adopt') { await db.set('rulesets/' + id, {compId: cid}); G.toast('Moved here.'); return; }
    if (a === 'review') { const r = findRuleset(t.dataset.ref, cid); if (r) await review(cid, t.dataset.ref, r); }
  } catch (x) { fail(x); }
}
// Opens "Update your upcoming events?" for the events on this ruleset.
const review = (compId, ref, r, quiet) => G.push(compId, 'scoring', rulesetChanges(ref, r), !quiet, e => e.ruleset?.id === ref);
export function rulesetInput(e) { if (!E || !e.target.closest?.('#rsform')) return; readRulesetForm(); const el = $('#rsdiff'); if (el && E.cur) el.innerHTML = changesHTML(); }
export const askRulesetName = v => ask({title: 'Save ruleset', message: 'Name for this ruleset:', placeholder: 'Mini Rock Rumble', value: v, ok: 'Save'});
