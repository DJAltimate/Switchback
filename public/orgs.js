import {regState, eventStart, eventDays} from './lib/regwindow.js';
import {pushRows, pushPatch, classChanges, generalRulesChange} from './lib/pushdown.js';
import {seasonStatus, seasonIdOf, bucketSeasons, suggestName, defaultRange, firstSeason, titleMinimum, seasonRecord, rangeText, seasonsOn as seasonsOnDate, findSeries, seriesIdOf, seriesList, seriesMinimum, seriesRecord, bySeries, SERIES_RULES, tieKey, tieDecision} from './lib/seasons.js';
import {listOrder} from './lib/recap.js';
import {doneOr} from './recapcard.js';
import {ask} from './lib/ask.js';
import {publicName} from './contacts.js';
import {watchSponsors, onSponsors, sponsorStrip} from './sponsors.js';
import {initRulesets, standards, rulesetsAdmin, rulesetsCard, watchForComp, rulesetClick, rulesetInput, readRulesetForm, defaultScoring} from './rulesets.js';
import {seasonStandings, titleOf, driverOf, DEFAULT_POINTS} from './lib/season.js';
import {seedClaims, lapsed} from './lib/numbers.js';
import {prizePlaces, seasonPrizeRecord, holdKey} from './lib/seasonprizes.js';
import {initSeasonAwards, awardsBox} from './seasonawards.js';
import {KINDS, kindName} from './lib/prizes.js';
import {walkLinksCard, watchAsks} from './walklinks.js';
import {initMyRegs, myRegsHTML} from './myregs.js';
import {initReturning, returningCard} from './returning.js';
import {fitFields, readFit, fitGap, classFitText} from './classfit.js';
import {oneName, classCounts, compClassesFrom, compClassList, normName} from './lib/classes.js';
import {roleAt, can as canRole, isOrganizer, memberId, memberRecord, validEmail, PERM_GROUPS, PRESETS, presetOf, permLabel, untilAfter, modActive} from './lib/roles.js';
import {betaPlan, DEFAULT_TIERS, LIMIT_KEYS, limitsOf, canAddEvent, eventUsage, usageLevel} from './lib/plans.js';
// Competitions (series of events), their teams, organizer applications and the admin page.
// Roles (public/lib/roles.js): admin (everything, everywhere), organizer (their own competitions and those
// competitions' events), moderator (contest-day helpers with the jobs an organizer switched on), and everyone else.
let G = {user: () => null}, COMPS = [], compsUnsub = null, APPS = [], MINE = [], mineUnsub = null, mineFor = '';
const listeners = new Set();
const $ = s => document.querySelector(s);

export function initOrgs(deps) {
  G = deps;
  initRulesets({db: G.db, esc: G.esc, toast: G.toast, contests: G.contests, onContests: G.onContests, comp: compById, push: startPush, pushCard});
  initSeasonAwards({db: G.db, esc: G.esc, toast: G.toast});
  initReturning({db: G.db, esc: G.esc, toast: G.toast});
  initMyRegs({db: G.db, user: G.user, esc: G.esc, toast: G.toast, contests: G.contests, seriesName: (compId, sid) => findSeries(SEASONS.filter(s => s.compId === compId), sid)?.series.name || ''});
  document.addEventListener('click', rulesetClick); document.addEventListener('input', rulesetInput);
}
export const comps = () => COMPS;
export const compById = id => COMPS.find(c => c.id === id) || null;
export function onComps(fn) { listeners.add(fn); return () => listeners.delete(fn); }
// Watched for everyone (competition names and themes are public) so event pages can tell moderators apart.
export function watchComps() {
  if (compsUnsub) return;
  watchSeasons();
  compsUnsub = G.db().watch('competitions', cs => { COMPS = cs.sort((a, b) => String(a.name).localeCompare(String(b.name))); listeners.forEach(f => { try { f(COMPS); } catch (e) {} }); });
}
// This person's own team records (organizer or moderator of which competitions). Called whenever sign-in changes.
export function watchTeam() {
  const u = G.user(), key = u ? u.uid + ':' + String(u.email || '').toLowerCase() : '';
  if (key === mineFor) return; mineFor = key; mineUnsub?.(); mineUnsub = null; MINE = [];
  if (u?.email) mineUnsub = G.db().watchWhere('members', 'email', String(u.email).toLowerCase(), l => { MINE = l || []; listeners.forEach(f => { try { f(COMPS); } catch (e) {} }); });
  if (u?.admin) migrateOnce();
  if (u && !tiersOn) { tiersOn = true; G.db().watch('config/tiers', d => { TIERS = d?.list?.length ? d.list : null; }); }
}
let tiersOn = false;
export const myMembers = () => MINE;
// Organizer of a competition (admins count as organizers everywhere).
export const isOrgOf = compId => isOrganizer(G.user(), MINE, compId);
export const myComps = () => { const u = G.user(); return u?.admin ? COMPS : COMPS.filter(c => isOrgOf(c.id)); };
// Competitions where this person helps as a moderator (in force for at least one event, or every event).
export const myModComps = () => COMPS.filter(c => MINE.some(m => m.compId === c.id && m.role === 'moderator' && (!m.until || Date.now() < m.until)));
// For an event: 'admin', 'organizer', 'moderator', 'none' or 'visitor'.
export const roleOf = contest => roleAt(G.user(), MINE, contest);
// Staff of an event = admin or organizer of its competition: everything, including setup.
export const isStaffOf = contest => ['admin', 'organizer'].includes(roleOf(contest));
// Anyone on the event's team, moderators included.
export const onTeamOf = contest => ['admin', 'organizer', 'moderator'].includes(roleOf(contest));
// One job (or any of a list) at an event. Organizers and admins can do them all.
export const canDo = (contest, perm) => canRole(G.user(), MINE, contest, perm);

const esc = s => G.esc(s);
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'comp';
const rand = () => Math.random().toString(36).slice(2, 7);
const post = (path, body) => G.idToken().then(idToken => fetch(path, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({...body, idToken})})).catch(() => {});

// ---------- apply ----------
export function applyPage(app, unsubs) {
  const u = G.user();
  if (!u) { app.innerHTML = `<h1>Run your competition on Switchback</h1><p>Sign in first, then apply. Once approved, you become the moderator of your competition: you create its events, set up classes and scoring, and run contest day.</p><a class="btn pri" href="#/signin">Sign in to apply</a>`; return; }
  app.innerHTML = `<h1>Apply to run a competition</h1>
  <p class="sub">A competition is a series of events, such as a monthly crawl. Once approved, you’ll be its moderator: you create its events, registration forms, classes and scoring, and run them on contest day.</p>
  <div id="myapps"></div>
  <div class="card" id="apform"><label class="f">Competition name</label><input type="text" id="ap-name" maxlength="80" placeholder="Mini Rock Rumble">
  <label class="f">Your name</label><input type="text" id="ap-you" maxlength="80" value="${esc(u.name || '')}">
  <label class="f">Where you hold events</label><input type="text" id="ap-where" maxlength="120" placeholder="Shop or club name, city and state">
  <label class="f">Website or social page <span class="muted">(optional)</span></label><input type="text" id="ap-web" maxlength="200">
  <label class="f">Ruleset you use</label><select id="ap-rules">${[...standards().map(r => r.name), 'Our own rules', 'Not sure yet'].map(n => `<option>${esc(n)}</option>`).join('')}</select>
  <label class="f">How often you hold events</label><select id="ap-often"><option>Monthly</option><option>A few times a year</option><option>Once a year</option><option>Weekly or more</option><option>Just one event so far</option></select>
  <label class="f">Tell us about your competition</label><textarea id="ap-about" rows="4" maxlength="2000" placeholder="Scales and classes you run, typical turnout, anything else we should know."></textarea>
  <p class="sub">We’ll email ${esc(u.email)} when your application is reviewed.</p>
  <div id="ap-st" class="note" hidden></div><button class="btn pri" data-o="apply">Send application</button></div>`;
  unsubs.push(G.db().watchWhere('applications', 'uid', u.uid, all => {
    const mine = all.sort((a, b) => b.ts - a.ts), el = $('#myapps'); if (!el) return;
    el.innerHTML = mine.length ? `<div class="card"><h3>Your applications</h3>${mine.map(a => `<div class="row" style="justify-content:space-between"><b>${esc(a.compName)}</b><span class="pill ${a.status === 'approved' ? '' : 'w'}">${esc(a.status)}</span></div>
      ${a.status === 'approved' && a.compId ? `<p><a class="btn sm pri" href="#/k/${esc(a.compId)}">Open your competition</a></p>` : ''}${a.status === 'declined' && a.reason ? `<p class="sub">${esc(a.reason)}</p>` : ''}`).join('')}</div>` : '';
  }));
}
async function sendApplication() {
  const u = G.user(), v = id => ($(id)?.value || '').trim(), st = $('#ap-st'), say = t => { st.hidden = false; st.textContent = t; };
  const app = {compName: v('#ap-name'), name: v('#ap-you'), where: v('#ap-where'), website: v('#ap-web'), rules: v('#ap-rules'), often: v('#ap-often'), about: v('#ap-about')};
  if (app.compName.length < 2) return say('Enter your competition’s name.');
  if (!app.name || !app.where || app.about.length < 10) return say('Fill in your name, where you hold events and a little about your competition.');
  try {
    const id = 'app-' + rand() + rand();
    await G.db().set('applications/' + id, {...app, uid: u.uid, email: u.email, status: 'pending', ts: Date.now()}, false);
    post('/api/apply', {appId: id});
    $('#apform').innerHTML = '<h3>Application sent</h3><p>Thanks! An admin will review it and email you the decision.</p>';
  } catch (e) { say('Could not send: ' + (e.message || e)); }
}

// ---------- admin page ----------
export function adminPage(app, unsubs) {
  const u = G.user(); if (!u?.admin) { location.hash = '#/'; return; }
  app.innerHTML = `<h1>Admin</h1><div class="tabs"><a class="tab on" href="#/admin">Applications</a><a class="tab" href="#/admin/comps">Competitions</a><a class="tab" href="#/admin/plans">Plans</a><a class="tab" href="#/admin/rulesets">Rulesets</a><a class="tab" href="#/bugs">Bugs</a></div><div id="adm">${G.sk(3)}</div>`;
  if (location.hash.startsWith('#/admin/comps')) { app.querySelectorAll('.tab').forEach((t, i) => t.classList.toggle('on', i === 1)); return compsAdmin(unsubs); }
  if (location.hash.startsWith('#/admin/plans')) { app.querySelectorAll('.tab').forEach((t, i) => t.classList.toggle('on', i === 2)); return plansAdmin(unsubs); }
  if (location.hash.startsWith('#/admin/rulesets')) { app.querySelectorAll('.tab').forEach((t, i) => t.classList.toggle('on', i === 3)); return rulesetsAdmin(unsubs); }
  // If the live feed hasn't delivered in 6 s (Safari can leave it stalled), read the list straight from the server once.
  let got = false;
  const show = all => { APPS = all; const el = $('#adm'); if (!el) return;
    const rows = all.sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || b.ts - a.ts);
    el.innerHTML = rows.length ? rows.map(a => a.kind === 'coorg' ? coorgCard(a) : `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(a.compName)}</h3><span class="pill ${a.status === 'approved' ? '' : 'w'}">${esc(a.status)}</span></div>
      <div class="sub">${esc(a.name)} · ${esc(a.email)} · ${new Date(a.ts).toLocaleDateString()}</div>
      <p>${esc(a.where)}${a.website ? ` · <a href="${esc(/^https?:/.test(a.website) ? a.website : 'https://' + a.website)}" target="_blank" rel="noopener">${esc(a.website)}</a>` : ''}</p>
      <p class="sub">Rules: ${esc(a.rules)} · ${esc(a.often)}</p><div class="rules">${esc(a.about)}</div>
      ${a.status === 'pending' ? `<div class="row"><button class="btn pri" data-o="approve" data-id="${a.id}">Approve</button><button class="btn" data-o="decline" data-id="${a.id}">Decline</button></div>`
        : a.compId ? `<p><a class="btn sm" href="#/k/${esc(a.compId)}">Open competition</a></p>` : a.reason ? `<p class="sub">Reason: ${esc(a.reason)}</p>` : ''}</div>`).join('') : '<div class="empty">No applications yet.</div>';
    G.setApps(all.filter(a => a.status === 'pending').length);
  };
  unsubs.push(G.db().watch('applications', all => { got = true; show(all); }));
  const t = setTimeout(async () => {
    if (got || !$('#adm')) return;
    try { const all = await G.db().listFresh('applications'); if (!got) show(all); }
    catch (e) { const el = $('#adm'); if (!got && el) el.innerHTML = '<div class="note">Couldn\u2019t reach the server. Check the connection, then <a href="#/admin" data-o="admreload">try again</a>.</div>'; }
  }, 6000);
  unsubs.push(() => clearTimeout(t));
}
function compsAdmin(unsubs) {
  let all = [];
  const draw = () => { const el = $('#adm'); if (!el) return;
    el.innerHTML = `<button class="btn pri" data-o="newcomp">+ New competition</button>` + (COMPS.length ? COMPS.map(c => { const team = all.filter(m => m.compId === c.id), orgs = team.filter(m => m.role === 'organizer'), mods = team.filter(m => m.role === 'moderator');
      return `<a class="card ev" href="#/k/${c.id}"><div class="in"><h3>${esc(c.name)}</h3><div class="sub">${orgs.map(m => esc(m.email)).join(', ') || 'No organizers yet'}${mods.length ? ` \u00b7 ${mods.length} moderator${mods.length > 1 ? 's' : ''}` : ''}</div></div></a>`; }).join('') : '<div class="empty">No competitions yet.</div>'); };
  draw(); const off = onComps(draw); G.addUnsub(off);
  unsubs.push(G.db().watch('members', l => { all = l || []; draw(); }));
}
// A co-organizer request from an organizer: approving it makes the invited person an organizer.
function coorgCard(a) {
  return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Co-organizer for ${esc(a.compName)}</h3><span class="pill ${a.status === 'approved' ? '' : 'w'}">${esc(a.status)}</span></div>
    <div class="sub">Asked by ${esc(a.name || '')} ${esc(a.email)} \u00b7 ${new Date(a.ts).toLocaleDateString()}</div>
    <p>Add <b>${esc(a.inviteEmail)}</b>${a.inviteName ? ` (${esc(a.inviteName)})` : ''} as an organizer.</p>${a.about ? `<div class="rules">${esc(a.about)}</div>` : ''}
    ${a.status === 'pending' ? `<div class="row"><button class="btn pri" data-o="approve" data-id="${a.id}">Approve</button><button class="btn" data-o="decline" data-id="${a.id}">Decline</button></div>` : a.reason ? `<p class="sub">Reason: ${esc(a.reason)}</p>` : ''}</div>`;
}
// An organizer record for someone (admins only; the rules refuse anyone else).
async function addOrganizer(compId, email, name = '') {
  const r = memberRecord({email, compId, role: 'organizer', name, addedBy: G.user()?.email || ''}); if (typeof r === 'string') return G.toast(r);
  await G.db().set('members/' + memberId(email, compId), r, false);
  if (!(await G.db().get('plans/' + compId).catch(() => null))) await G.db().set('plans/' + compId, betaPlan(), false);
}
// One-time move from the old moderator list (competitions.modEmails) to organizer records, and a free beta plan for
// every competition. Runs on an admin's device; safe to run again.
let migrated = false;
function migrateOnce() {
  const go = async () => {
    if (migrated || !COMPS.length || !G.user()?.admin) return; migrated = true; const db = G.db(); let moved = 0;
    for (const c of COMPS) {
      try {
        for (const em of (c.modEmails || [])) { if (!(await db.get('members/' + memberId(em, c.id)))) { await addOrganizer(c.id, em); moved++; } }
        if ((c.modEmails || []).length || (c.moderators || []).length) await db.set('competitions/' + c.id, {modEmails: [], moderators: []});
        if (!(await db.get('plans/' + c.id))) await db.set('plans/' + c.id, betaPlan(c.ts || Date.now()), false);
      } catch (e) { console.warn('team move', c.id, e); }
    }
    if (moved) G.toast(`Moved ${moved} organizer${moved > 1 ? 's' : ''} to the new team records.`);
  };
  if (COMPS.length) go(); else { const off = onComps(() => { off(); go(); }); }
}
async function approve(id, all) {
  const a = all.find(x => x.id === id); if (!a || a.status !== 'pending') return;
  if (a.kind === 'coorg') {
    if (!confirm(`Make ${a.inviteEmail} a co-organizer of ${a.compName}? They get full organizer access once they sign in with that email.`)) return;
    await G.db().set('members/' + memberId(a.inviteEmail, a.compId), memberRecord({email: a.inviteEmail, compId: a.compId, role: 'organizer', name: a.inviteName || '', addedBy: G.user().email}), false);
    await G.db().set('applications/' + id, {status: 'approved', decidedAt: Date.now(), decidedBy: G.user().email});
    post('/api/decision', {appId: id}); G.toast(`${a.inviteEmail} is now a co-organizer. ${a.name || a.email} has been emailed.`); return;
  }
  if (!confirm(`Approve ${a.compName}? ${a.name} (${a.email}) becomes its organizer.`)) return;
  const compId = slug(a.compName) + '-' + rand();
  await G.db().set('competitions/' + compId, {name: a.compName, about: a.about || '', where: a.where || '', website: a.website || '', rules: a.rules || '', theme: '', status: 'active',
    createdBy: G.user().uid, ts: Date.now(), fromApp: id}, false);
  await addOrganizer(compId, a.email, a.name);
  await G.db().set('applications/' + id, {status: 'approved', compId, decidedAt: Date.now(), decidedBy: G.user().email});
  post('/api/decision', {appId: id}); G.toast(`Approved. ${a.name} has been emailed.`);
}
async function decline(id, all) {
  const a = all.find(x => x.id === id); if (!a) return;
  const reason = await ask({title: `Decline ${a.compName}?`, message: `Optional reason, included in the email to ${a.email}:`, ok: 'Decline', danger: true}); if (reason === null) return;
  await G.db().set('applications/' + id, {status: 'declined', reason: reason.trim(), decidedAt: Date.now(), decidedBy: G.user().email});
  post('/api/decision', {appId: id}); G.toast('Declined. The applicant has been emailed.');
}

// ---------- competition page ----------
// ---------- seasons ----------
// seasons/{id} (public lib/seasons.js): every event is in one season, picked on its Setup or by its date.
let SEASONS = [], seasonsOn = false, seasonsLoaded = false;
export const allSeasons = () => SEASONS;
export const seasonsOf = compId => SEASONS.filter(s => s.compId === compId);
export const seasonById = id => SEASONS.find(s => s.id === id) || null;
// The season an event is in (its own pick, else by date), or ''.
export const contestSeasonId = c => seasonIdOf(c, SEASONS, eventStart(c));
// The series an event is in (only while the series exists), and a series by id: {season, series} or null.
export const contestSeriesId = c => seriesIdOf(c, SEASONS);
export const seriesById = id => findSeries(SEASONS, id);
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function watchSeasons() {
  if (seasonsOn) return; seasonsOn = true;
  G.db().watch('seasons', l => { SEASONS = l || []; seasonsLoaded = true; Object.keys(SEASON).forEach(k => delete SEASON[k]); listeners.forEach(f => { try { f(COMPS); } catch (e) {} }); });
}
// Events of one competition grouped for its Season dropdown (Current, Future or Past): [{season, events}], seasons in
// dropdown order. Events with no season go in an untitled group: Current while upcoming, Past once over.
export function seasonGroups(compId, evs, when, staff) {
  const t = today(), b = bucketSeasons(seasonsOf(compId), t, {staff});
  const groups = b[when].map(s => ({season: s, events: evs.filter(e => contestSeasonId(e) === s.id)}));
  const loose = evs.filter(e => !contestSeasonId(e)), past = e => { const d = eventDays(e).end; return d && d < t; };
  const mine = when === 'past' ? loose.filter(past) : when === 'current' ? loose.filter(e => !past(e)) : [];
  if (mine.length) groups.push({season: null, events: mine});
  return groups;
}
// The Season dropdown (Current, Future, Past) shown under a competition's name, and, once the competition has a
// series, the By date / By series switch for how each season's events are listed.
export const seasonPicker = (key, when, attr = 'data-ochg="seasonwhen"') => { const compId = key.replace(/^[a-z]:/, ''), sort = SEASONVIEW['sort:' + key] || 'date';
  return `<div class="row seasonpick"><label class="f2" style="margin:0"><span class="seasonlbl">Season</span>
  <select ${attr} data-id="${esc(key)}" aria-label="Season">${[['current', 'Current'], ['future', 'Future'], ['past', 'Past']].map(([v, l]) => `<option value="${v}" ${when === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  ${seasonsOf(compId).some(x => seriesList(x).length) ? `<label class="f2" style="margin:0"><span class="seasonlbl">Show</span><select data-ochg="seasonsort" data-id="${esc(key)}" aria-label="List events">${[['date', 'By date'], ['series', 'By series']].map(([v, l]) => `<option value="${v}" ${sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}</div>`; };
// One season group's events, by date or split by series (each series, then one-off events).
export function seasonBody(key, g, card) {
  if ((SEASONVIEW['sort:' + key] || 'date') !== 'series' || !g.season || !seriesList(g.season).length) return g.events.map(card).join('');
  return bySeries(g.season, g.events, contestSeriesId, eventStart).map(x => `<div class="serieshead">${x.series ? `<b>${esc(x.series.name)}</b> <span class="sub">${x.events.length} round${x.events.length === 1 ? '' : 's'}</span>` : '<b>One-off events</b>'}</div>${x.events.map(card).join('')}`).join('');
}
export const seasonHead = s => s ? `<div class="seasonhead"><b>${esc(s.name)}</b>${s.published ? '' : ' <span class="pill w">draft</span>'}<span class="sub">${esc(rangeText(s))}</span></div>` : '<div class="seasonhead"><b>Not in a season</b></div>';
// Home and competition pages open on Current every time.
export const SEASONVIEW = {};

// The first season, for a competition that had events before seasons existed: one season covering all of them,
// with the competition's old points settings, and every event put in it. Runs once, from an organizer's screen.
let migrating = new Set();
async function migrateSeasons(c) {
  if (!seasonsLoaded || migrating.has(c.id) || c.seasonsMigrated || seasonsOf(c.id).length) return;
  const evs = (G.contests() || []).filter(e => e.compId === c.id); if (!evs.length) return;
  const first = firstSeason(evs.map(e => eventStart(e))); if (!first) return;
  migrating.add(c.id);
  const id = c.id + '-s1', db = G.db();
  try {
    await db.set('seasons/' + id, {compId: c.id, ...first, published: true, points: c.points?.length ? c.points : DEFAULT_POINTS, bestN: Number(c.bestN) || 0, minPct: 60,
      awards: !!c.seasonAwards, allAround: false, final: !!c.seasonFinal, ts: Date.now(), createdBy: G.user()?.uid || ''}, false);
    for (const e of evs) if (!e.seasonId) await db.set('contests/' + e.id, {seasonId: id});
    await db.set('competitions/' + c.id, {seasonsMigrated: true});
  } catch (e) { migrating.delete(c.id); console.warn('season setup', e); }
}

// ---- season standings ----
const SEASON = {}, SEASONTAB = {}; let lastSeason = null;
const clearSeasonCache = () => { Object.keys(SEASON).forEach(k => delete SEASON[k]); };
// Is the title minimum measured against every event (the season is over or final), or the ones held so far?
const minOf = (s, held, all) => titleMinimum(s.final || seasonStatus(s, today()) === 'past' ? all : held, s.minPct ?? 60);
// Can this person settle a title tie in this competition? Organizers, admins, and moderators of every event with the
// "Decide standings ties" job.
const canTies = compId => isOrgOf(compId) || !!G.user()?.admin || MINE.some(m => m.compId === compId && m.role === 'moderator' && (m.perms || []).includes('ties') && !(m.events || []).length && (!m.until || Date.now() < m.until));
// The standings being shown: the whole season, or one of its series. Settings come from the series when there is one.
function scopeOf(se, sid) {
  const x = seriesList(se).find(r => r.id === sid) || null;
  return {se, x, id: x ? x.id : 'season', name: x ? x.name : se.name, word: x ? 'series' : 'season', points: x?.points?.length ? x.points : se.points?.length ? se.points : DEFAULT_POINTS,
    bestN: Number(x ? x.bestN : se.bestN) || 0, final: !!(x ? x.final : se.final), awards: !!(x ? x.awards : se.awards), prizes: !!(x ? x.prizes : se.prizes), allAround: !x && !!se.allAround};
}
// Champions (optional per season or series): each class's title holder who meets the minimum, plus the All-around
// top 3. A title still tied after every tie-break waits for the organizer: run-off winner or co-champions.
function seasonChamps(sc, s) {
  const {se} = sc, nm = r => `${r.carNumber ? '#' + esc(r.carNumber) + ' ' : ''}${esc(r.name)}`, fin = sc.final, staff = isOrgOf(se.compId) || !!G.user()?.admin, judge = canTies(se.compId);
  const line = (label, rows) => {
    const w = titleOf(rows); if (!w.length) return '';
    if (w.length === 1) return `<div><b>${esc(label)}:</b> ${nm(w[0])}</div>`;
    const key = tieKey(sc.id, label), ids = w.map(r => r.driver), dec = tieDecision(se.ties, key, ids), d = esc(ids.join('|'));
    const change = judge ? ` <button class="btn sm" data-o="tieclear" data-se="${esc(se.id)}" data-k="${esc(key)}">Change</button>` : '';
    if (dec?.how === 'co') return `<div><b>${esc(label)}:</b> ${w.map(nm).join(' and ')} <span class="pill">co-champions</span>${change}</div>`;
    if (dec) return `<div><b>${esc(label)}:</b> ${nm(w.find(r => r.driver === dec.winner))} <span class="pill">won the run-off</span>${change}</div>`;
    return `<div class="tiebox"><b>${esc(label)}:</b> ${w.map(nm).join(' and ')} are tied for the title <span class="pill w">organizer decides</span>
      <div class="sub">Same points, wins and places, head-to-head and latest shared result. The organizer decides: a run-off, or co-champions.</div>
      ${judge ? `<div class="row wrap" style="margin-top:6px">${w.map(r => `<button class="btn sm" data-o="tiedecide" data-se="${esc(se.id)}" data-k="${esc(key)}" data-d="${d}" data-how="runoff" data-w="${esc(r.driver)}">${esc(r.name)} won the run-off</button>`).join('')}<button class="btn sm" data-o="tiedecide" data-se="${esc(se.id)}" data-k="${esc(key)}" data-d="${d}" data-how="co">Co-champions</button></div>` : ''}</div>`;
  };
  const top = sc.allAround ? s.overall.filter(r => r.eligible).slice(0, 3) : [];
  const fx = sc.x ? `data-o="seriesfinal" data-se="${esc(se.id)}" data-x="${esc(sc.x.id)}"` : `data-o="seasonfinal" data-id="${esc(se.id)}"`;
  return `<div class="card sschamps"><h3 style="margin-top:0">${sc.x ? 'Series' : 'Season'} champions ${fin ? '<span class="pill">final</span>' : '<span class="pill w">so far</span>'}</h3>
    ${s.byClass.map(k => line(k.name, k.rows)).join('')}
    ${sc.allAround && titleOf(s.overall).length > 1 ? line('All-around', s.overall) : ''}
    ${top.length ? `<div class="row wrap" style="margin-top:8px">${top.map((r, i) => `<div class="sschamp r${i + 1}"><b>${['1st', '2nd', '3rd'][i]} All-around</b><div>${nm(r)}</div><div class="sub">${r.points} pts</div></div>`).join('')}</div>` : ''}
    ${staff ? `<p><button class="btn sm" ${fx} data-v="${fin ? '' : '1'}">${fin ? `Reopen the ${sc.word}` : `Mark the ${sc.word} final`}</button></p>` : ''}</div>`;
}
// ---- season and series prizes ----
// Planned per class place under the standings. Winners come from the standings (eligible drivers only) and are
// handed out once the season or series is final, unless the organizer holds that place for a review.
const SPZ = {}, SPZSUB = {}; let PZADD = '';
function seasonPrizes(seId) {
  if (!SPZSUB[seId]) {
    SPZSUB[seId] = true;   // set first: the watch can answer before it returns
    SPZSUB[seId] = G.db().watchWhere('seasonPrizes', 'seasonId', seId, l => { SPZ[seId] = l || []; setTimeout(() => { if (lastSeason) loadSeason(...lastSeason); }, 0); });
  }
  return SPZ[seId] || [];
}
function prizesBox(sc, s) {
  const {se} = sc, staff = isOrgOf(se.compId) || !!G.user()?.admin, all = seasonPrizes(se.id).filter(p => p.scope === sc.id);
  const nm = r => `${r.carNumber ? '#' + esc(r.carNumber) + ' ' : ''}${esc(r.name)}`, ord = n => ['', '1st', '2nd', '3rd'][n];
  const groups = [...s.byClass.map(k => [k.name, k.rows]), ...(sc.allAround ? [['All-around', s.overall]] : [])];
  if (!staff && !all.length) return '';
  const one = (cls, rows) => {
    const places = prizePlaces(rows, tieDecision(se.ties, tieKey(sc.id, cls), titleOf(rows).map(r => r.driver)));
    const lines = [1, 2, 3].map(pl => {
      const list = all.filter(p => p.cls === cls && Number(p.place) === pl).sort((a, b) => (a.ts || 0) - (b.ts || 0)), hk = holdKey(sc.id, cls, pl), held = !!se.prizeHold?.[hk];
      if (!list.length && !staff) return '';
      const w = places[pl], who = w?.rows ? w.rows.map(nm).join(' and ') + (w.co ? ' <span class="pill">co-champions</span>' : '') : w?.tie ? `${w.tie.map(nm).join(', ')} <span class="pill w">tied: organizer decides</span>` : '<span class="muted">nobody yet</span>';
      const ready = sc.final && !held && w?.rows?.length;
      const pz = list.map(p => `<div class="row spz"><span class="grow">${esc(p.title)} <span class="sub">${esc(kindName(p.kind))}${Number(p.value) > 0 ? ' \u00b7 $' + esc(p.value) : ''}${p.sponsor ? ' \u00b7 from ' + esc(p.sponsor) : ''}</span>${p.given ? ` <span class="pill">handed to ${esc(p.given.name)}</span>` : ''}</span>
        ${staff ? (p.given ? `<button class="btn sm" data-o="spzgive" data-id="${esc(p.id)}">Undo</button>` : ready ? `<button class="btn sm pri" data-o="spzgive" data-id="${esc(p.id)}" data-v="1" data-pl="${pl}" data-cls="${esc(cls)}">Handed over</button>` : '') + ` <button class="btn sm" data-o="spzdel" data-id="${esc(p.id)}">Remove</button>` : ''}</div>`).join('');
      const add = PZADD === hk ? `<div class="row wrap spzform"><input id="spz-title" maxlength="80" placeholder="Prize, like Champion trophy"><select id="spz-kind">${KINDS.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select><input id="spz-value" type="number" min="0" step="1" placeholder="Value $" style="width:90px"><input id="spz-sponsor" maxlength="60" placeholder="Sponsor (optional)"><button class="btn sm pri" data-o="spzsave" data-se="${esc(se.id)}" data-scope="${esc(sc.id)}" data-cls="${esc(cls)}" data-pl="${pl}">Add</button><button class="btn sm" data-o="spzadd" data-k="">Cancel</button></div>` : '';
      return `<div class="spzplace"><div><b>${ord(pl)}</b> ${who}${held ? ' <span class="pill w">held for review</span>' : ''}</div>${pz}${add}
        ${staff ? `<div class="row wrap">${PZADD === hk ? '' : `<button class="linkbtn" data-o="spzadd" data-k="${esc(hk)}">+ Prize</button>`}${list.length ? `<button class="linkbtn" data-o="spzhold" data-se="${esc(se.id)}" data-k="${esc(hk)}" data-v="${held ? '' : '1'}">${held ? 'Release the hold' : 'Hold for review'}</button>` : ''}</div>` : ''}</div>`;
    }).join('');
    return lines.trim() ? `<div class="spzclass"><h4>${esc(cls)}</h4>${lines}</div>` : '';
  };
  return `<div class="card sspz"><h3 style="margin-top:0">${sc.x ? 'Series' : 'Season'} prizes</h3>
    <p class="sub">${sc.final ? `The ${sc.word} is final. Hand each prize over when you\u2019re ready.` : `Winners so far. Prizes are handed over once the ${sc.word} is marked final.`} Only drivers who meet the ${sc.word} minimum can win.${staff ? ' Hold a place to wait for a review, for example if cheating is alleged.' : ''}</p>
    ${groups.map(([cls, rows]) => one(cls, rows)).join('')}</div>`;
}
// The standings of a season or series, added up from every published event that counts for it.
async function standingsFor(c, sc, counted) {
  const {se} = sc, events = []; let missed = false;
  await Promise.all(counted.filter(x => x.published).map(async e => {
    try { const [runs, scores] = await Promise.all([G.db().list(`contests/${e.id}/runs`), G.db().list(`contests/${e.id}/scores`)]); events.push({id: e.id, name: e.name, date: eventStart(e) || '', classes: (e.classes || []).filter(k => classCounts(k, c.classes, se)), scoreButtons: e.scoreButtons || [], runs, scores}); } catch (x) { missed = true; }
  }));
  events.sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
  const held = events.filter(e => e.scores.some(s => s.status === 'final')).length, all = counted.filter(x => x.published).length;
  const over = sc.final || seasonStatus(se, today()) === 'past';
  const min = sc.x ? seriesMinimum(over ? all : held, sc.x.minRule) : minOf(se, held, all);
  return {at: Date.now(), missed, se: se.id, scope: sc.id, min, held, events: events.filter(e => e.scores.some(s => s.status === 'final')), s: seasonStandings(oneName(events.filter(e => e.scores.some(s => s.status === 'final')), c.classes), {points: sc.points, bestN: sc.bestN, minEvents: min})};
}
const countedIn = (sc, evs) => evs.filter(e => contestSeasonId(e) === sc.se.id && (sc.x ? contestSeriesId(e) === sc.x.id : e.countsSeason !== false));
// The titles an account's drivers hold in seasons and series marked final with champions shown. Not while 1st place is
// held for review or a tie waits for the organizer. entered = ids of the events they entered.
const TITLES = {};
export async function titlesOf(uid, entered) {
  const out = [], want = [];
  for (const se of SEASONS) {
    const c = compById(se.compId); if (!c) continue;
    for (const sid of ['', ...seriesList(se).map(x => x.id)]) {
      const sc = scopeOf(se, sid); if (!sc.final || !sc.awards) continue;
      const counted = countedIn(sc, (G.contests() || []).filter(e => e.compId === c.id)); if (!counted.some(e => entered.includes(e.id))) continue;
      // Standings read every run of the season, so they are kept for five minutes and shared by everything that asks meanwhile.
      const key = se.id + ':' + sc.id; if (!TITLES[key] || Date.now() - TITLES[key].at > 300e3) TITLES[key] = {at: Date.now(), p: standingsFor(c, sc, counted)};
      want.push({se, sc, key, had: TITLES[key]});
    }
  }
  const got = await Promise.all(want.map(w => w.had.p.catch(() => ({missed: true}))));
  want.forEach(({se, sc, key, had}, i) => {
    if (got[i].missed) { if (TITLES[key] === had) delete TITLES[key]; return; }   // an event didn't load: no title on part of the results
    got[i].s.byClass.forEach(k => {
      const w = prizePlaces(k.rows, tieDecision(se.ties, tieKey(sc.id, k.name), titleOf(k.rows).map(r => r.driver)))[1]; if (!w?.rows || se.prizeHold?.[holdKey(sc.id, k.name, 1)]) return;
      w.rows.filter(r => r.driver.startsWith(uid + '#')).forEach(r => out.push({scope: sc.name, cls: k.name, driver: r.driver, co: !!w.co, date: got[i].s.events.at(-1)?.date || '', events: Object.keys(r.perEvent)}));
    });
  });
  return out;
}
async function loadSeason(c, se, evs) {
  lastSeason = [c, se, evs];
  const box = document.getElementById('season'); if (!box) return;
  if (!se) { box.innerHTML = '<p class="muted">No season to show yet.</p>'; return; }
  const staff = isOrgOf(c.id) || !!G.user()?.admin;
  const series = seriesList(se).filter(x => staff || evs.some(e => e.published && contestSeriesId(e) === x.id));
  const sc = scopeOf(se, series.some(x => x.id === SEASONTAB.scope) ? SEASONTAB.scope : '');
  const counted = countedIn(sc, evs);
  const key = se.id + ':' + sc.id + ':' + counted.map(e => e.id).join(','), hit = SEASON[key];
  const chips = series.length ? `<div class="row wrap schedf scopes">${[['', 'Whole season'], ...series.map(x => [x.id, x.name])].map(([v, l]) => `<button class="chip ${(sc.x?.id || '') === v ? 'on' : ''}" data-o="seasonscope" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>` : '';
  if (!hit || Date.now() - hit.at > 60e3) {
    if (!hit) box.innerHTML = chips + `<p class="muted">Adding up the ${sc.word}\u2026</p>`;
    SEASON[key] = await standingsFor(c, sc, counted);
  }
  const {s, min, held} = SEASON[key], el = document.getElementById('season'); if (!el) return;
  if (staff && !sc.x) releaseNumbers(c, se, s);
  if (!s.byClass.length) { el.innerHTML = chips + `<p class="muted">No results yet ${sc.x ? 'in this series' : 'this season'}.</p>`; return; }
  const champs = (sc.awards ? seasonChamps(sc, s) : '') + (sc.prizes ? prizesBox(sc, s) : '') + (sc.x ? '' : awardsBox(se, SEASON[key].events, {staff, over: sc.final || seasonStatus(se, today()) === 'past', missed: SEASON[key].missed}));
  const evh = s.events.map(e => `<th title="${esc(e.name)}">${esc(e.date ? e.date.slice(5) : e.name.slice(0, 6))}</th>`).join('');
  const why = r => r.tie ? ' <span class="pill w">tied</span>' : r.tb ? `<small class="muted"> (${esc(r.tb)})</small>` : '';
  const table = rows => `<div class="card scroll"><table class="ntab season"><tr><th>#</th><th>Driver</th>${evh}<th>Ran</th><th>Points</th></tr>${rows.map(r => `<tr class="${r.rank <= 3 && r.eligible ? 'sstop' : ''} ${r.eligible ? '' : 'inelig'}"><td><b>${r.rank}</b></td><td>${r.carNumber ? '#' + esc(r.carNumber) + ' ' : ''}${esc(r.name)}${r.eligible ? '' : ' *'}${why(r)}</td>${s.events.map(e => { const x = r.perEvent[e.id]; return `<td>${x ? `${x.points}${x.place && x.place < 99 ? `<small> (${x.place})</small>` : ''}` : '\u2013'}</td>`; }).join('')}<td>${r.events}</td><td><b>${r.points}</b></td></tr>`).join('')}</table></div>`;
  const tabs = [...s.byClass.map((k, i) => [String(i), k.name]), ...(sc.allAround ? [['overall', 'All-around']] : [])];
  const tab = tabs.some(([v]) => v === SEASONTAB.v) ? SEASONTAB.v : '0';
  const rows = tab === 'overall' ? s.overall : s.byClass[Number(tab)]?.rows || [];
  const minText = !min ? '' : sc.x ? ` * Ran fewer than ${min} round${min === 1 ? '' : 's'}${sc.x.minRule === 'allButOne' && min < held ? ' (all but one)' : ''}: not eligible for the series title.` : ` * Ran fewer than ${min} event${min === 1 ? '' : 's'} (${se.minPct ?? 60}%): not eligible for the season title.`;
  el.innerHTML = chips + champs + `<div class="row wrap schedf">${tabs.map(([v, l]) => `<button class="chip ${tab === v ? 'on' : ''}" data-o="season" data-v="${v}">${esc(l)}</button>`).join('')}</div>
    ${table(rows)}
    <p class="sub">${held} ${sc.x ? 'round' : 'event'}${held === 1 ? '' : 's'} with results. Points by place in each class: ${sc.points.join(', ')}${sc.bestN ? ` \u00b7 each driver\u2019s best ${sc.bestN} event${sc.bestN > 1 ? 's' : ''} count` : ' \u00b7 every event counts'}. Equal points: more wins (then 2nds, and so on), then head-to-head, then the latest result they shared. Still tied: they share the place, and the organizer decides a title.${minText}</p>`;
}

// ---- Manage > Seasons (organizers) ----
let SEDIT = null;   // the season being edited: an id, 'new', or null
function seasonsCard(c) {
  const list = seasonsOf(c.id).sort((a, b) => String(b.start).localeCompare(String(a.start))), t = today();
  const status = s => ({current: 'current', future: 'future', past: 'past'})[seasonStatus(s, t)];
  return `<div class="card" id="seasonsadmin"><h3>Seasons</h3><p class="sub">A season is a date range. Each event goes in the season its date falls in, unless you pick another on its Setup. Season standings, points and champions belong to the season. A series is a set of rounds inside one season with its own standings; events not in a series are one-off events and still count for the season.</p>
    ${list.map(s => `<div class="row seasonrow"><div class="grow"><b>${esc(s.name)}</b> <span class="pill ${status(s) === 'current' ? '' : 'w'}">${status(s)}</span>${s.published ? '' : ' <span class="pill w">draft</span>'}${s.final ? ' <span class="pill">final</span>' : ''}<div class="sub">${esc(rangeText(s))} \u00b7 ${(G.contests() || []).filter(e => e.compId === c.id && contestSeasonId(e) === s.id).length} events</div></div><button class="btn sm" data-o="seasonedit" data-id="${esc(s.id)}">Edit</button></div>${SEDIT === s.id ? seasonForm(c, s) : ''}${seriesRows(c, s)}`).join('') || '<p class="muted">No seasons yet.</p>'}
    ${SEDIT === 'new' ? seasonForm(c, null) : `<p><button class="btn pri" data-o="seasonedit" data-id="new">+ New season</button></p>`}</div>`;
}
function seasonForm(c, s) {
  const lastEnd = seasonsOf(c.id).map(x => x.end).sort().pop(), d = s || (() => { const r = defaultRange(lastEnd ? nextDay(lastEnd) : today()); return {...r, name: suggestName(r.start, r.end), published: false, points: c.points?.length ? c.points : DEFAULT_POINTS, bestN: Number(c.bestN) || 0, minPct: 60, awards: !!c.seasonAwards}; })();
  return `<div class="card seasonform">
    <label class="f">Name</label><input type="text" id="se-name" maxlength="60" value="${esc(d.name || '')}" placeholder="Winter 2026\u201327">
    <div class="row"><label class="f2 grow">Starts<input type="date" id="se-start" value="${esc(d.start || '')}"></label><label class="f2 grow">Ends<input type="date" id="se-end" value="${esc(d.end || '')}"></label></div>
    <label class="f" style="font-weight:400"><input type="checkbox" id="se-pub" ${d.published ? 'checked' : ''}> Published (drivers can see this season and its events)</label>
    <label class="f">Points by place</label><input type="text" id="se-points" value="${esc((d.points?.length ? d.points : DEFAULT_POINTS).join(', '))}"><p class="sub">1st, 2nd, 3rd... in each class at each event. Places past the end of the list get 0.</p>
    <div class="row"><label class="f2 grow">Events that count<select id="se-best"><option value="0" ${!Number(d.bestN) ? 'selected' : ''}>Every event</option>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option value="${n}" ${Number(d.bestN) === n ? 'selected' : ''}>Each driver\u2019s best ${n}</option>`).join('')}</select></label>
      <label class="f2 grow">Title minimum<select id="se-min">${[60, 50, 75, 100, 0].map(n => `<option value="${n}" ${Number(d.minPct ?? 60) === n ? 'selected' : ''}>${n ? n + '% of events' : 'No minimum'}</option>`).join('')}</select></label></div>
    <p class="sub">Rounded up: with 8 events, 60% means 5. Events switched off on their Setup don\u2019t count.</p>
    <label class="f" style="font-weight:400"><input type="checkbox" id="se-awards" ${d.awards ? 'checked' : ''}> Show the season champions</label>
    <label class="f" style="font-weight:400"><input type="checkbox" id="se-prizes" ${d.prizes ? 'checked' : ''}> Season prizes <span class="sub">(planned and handed out under the standings)</span></label>
    <label class="f" style="font-weight:400"><input type="checkbox" id="se-all" ${d.allAround ? 'checked' : ''}> All-around table (each driver\u2019s classes added up)</label>
    ${(c.classes || []).length ? `<label class="f">Classes this season</label><p class="sub" style="margin-top:0">Untick a class the season doesn\u2019t run. Events can still add it as an event-only class.</p><div class="row wrap">${c.classes.map(k => `<label class="chip" style="font-weight:400"><input type="checkbox" class="se-cls" value="${esc(k.id)}" ${(d.classesOff || []).includes(k.id) ? '' : 'checked'}> ${esc(k.name)}</label>`).join('')}</div>` : ''}
    <div class="row"><button class="btn pri" data-o="seasonsave" data-id="${esc(s?.id || '')}" data-c="${esc(c.id)}">Save</button><button class="btn" data-o="seasonedit" data-id="">Cancel</button>
    ${s ? `<button class="btn warn sm" data-o="seasondel" data-id="${esc(s.id)}">Delete\u2026</button>` : ''}</div></div>`;
}
// The series of one season, under it in Manage > Seasons.
let XEDIT = null;   // 'seasonId:new' or 'seasonId:seriesId' while a series form is open
function seriesRows(c, se) {
  const evs = (G.contests() || []).filter(e => e.compId === c.id), rounds = x => evs.filter(e => contestSeriesId(e) === x.id).length;
  return `<div class="seriesrows">${seriesList(se).map(x => `<div class="row seasonrow sub2"><div class="grow">\u21b3 <b>${esc(x.name)}</b>${x.final ? ' <span class="pill">final</span>' : ''}<div class="sub">${rounds(x)} round${rounds(x) === 1 ? '' : 's'} \u00b7 title: ${esc((SERIES_RULES.find(r => r[0] === x.minRule) || SERIES_RULES[0])[1].toLowerCase())}</div></div><button class="btn sm" data-o="seriesedit" data-id="${esc(se.id + ':' + x.id)}">Edit</button></div>${XEDIT === se.id + ':' + x.id ? seriesForm(c, se, x) : ''}`).join('')}
    ${XEDIT === se.id + ':new' ? seriesForm(c, se, null) : `<p style="margin:4px 0 10px"><button class="btn sm" data-o="seriesedit" data-id="${esc(se.id)}:new">+ Series in ${esc(se.name)}</button></p>`}</div>`;
}
function seriesForm(c, se, x) {
  const d = x || {name: '', points: [], bestN: 0, minRule: 'all', awards: !!se.awards};
  const evs = (G.contests() || []).filter(e => e.compId === c.id && contestSeasonId(e) === se.id).sort((a, b) => (eventStart(a) || '').localeCompare(eventStart(b) || ''));
  return `<div class="card seasonform seriesform">
    <label class="f">Series name</label><input type="text" id="sx-name" maxlength="60" value="${esc(d.name)}" placeholder="Crawler Cup">
    <label class="f">Rounds <span class="muted">(events of ${esc(se.name)})</span></label>
    ${evs.map(e => { const other = contestSeriesId(e) && contestSeriesId(e) !== x?.id ? seriesById(contestSeriesId(e))?.series : null;
      return `<label class="f" style="font-weight:400;margin:4px 0"><input type="checkbox" class="sx-ev" value="${esc(e.id)}" ${x && contestSeriesId(e) === x.id ? 'checked' : ''}> ${esc(e.name)} <span class="sub">${esc(G.dateStr(e) || 'no date')}${other ? ` \u00b7 now in ${esc(other.name)}` : ''}</span></label>`; }).join('') || '<p class="muted">No events in this season yet. Add events, then tick them here or pick the series on each event\u2019s Setup.</p>'}
    <p class="sub">A series stays inside its season. To add a later date, extend the season first.</p>
    <label class="f">Points by place <span class="muted">(blank = the season\u2019s)</span></label><input type="text" id="sx-points" value="${esc((d.points || []).join(', '))}" placeholder="${esc((se.points?.length ? se.points : DEFAULT_POINTS).join(', '))}">
    <div class="row"><label class="f2 grow">Rounds that count<select id="sx-best"><option value="0" ${!Number(d.bestN) ? 'selected' : ''}>Every round</option>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option value="${n}" ${Number(d.bestN) === n ? 'selected' : ''}>Each driver\u2019s best ${n}</option>`).join('')}</select></label>
      <label class="f2 grow">Title minimum<select id="sx-min">${SERIES_RULES.map(([v, l]) => `<option value="${v}" ${d.minRule === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <p class="sub">\u201cAll but one\u201d only applies once the series has 5 or more rounds; with fewer, every round is needed.</p>
    <label class="f" style="font-weight:400"><input type="checkbox" id="sx-awards" ${d.awards ? 'checked' : ''}> Show the series champions</label>
    <label class="f" style="font-weight:400"><input type="checkbox" id="sx-prizes" ${d.prizes ? 'checked' : ''}> Series prizes <span class="sub">(separate from season prizes)</span></label>
    <div class="row"><button class="btn pri" data-o="seriessave" data-se="${esc(se.id)}" data-x="${esc(x?.id || '')}">Save</button><button class="btn" data-o="seriesedit" data-id="">Cancel</button>
    ${x ? `<button class="btn warn sm" data-o="seriesdel" data-se="${esc(se.id)}" data-x="${esc(x.id)}">Delete\u2026</button>` : ''}</div></div>`;
}
async function saveSeries(sid, xid) {
  const se = seasonById(sid); if (!se) return;
  const v = q => ($(q)?.value || '').trim(), id = xid || slug(v('#sx-name')) + '-' + rand();
  const rec = seriesRecord({name: v('#sx-name'), points: v('#sx-points'), bestN: v('#sx-best'), minRule: v('#sx-min'), awards: $('#sx-awards')?.checked, prizes: $('#sx-prizes')?.checked, final: !!seriesList(se).find(x => x.id === xid)?.final}, id);
  if (typeof rec === 'string') return G.toast(rec);
  const list = seriesList(se).filter(x => x.id !== id); const at = seriesList(se).findIndex(x => x.id === id);
  list.splice(at < 0 ? list.length : at, 0, rec);
  if (list.length > 20) return G.toast('A season can have up to 20 series.');
  const db = G.db(); await db.set('seasons/' + sid, {series: list});
  const picked = new Set([...document.querySelectorAll('.sx-ev:checked')].map(i => i.value));
  for (const e of (G.contests() || []).filter(e => e.compId === se.compId)) {
    if (picked.has(e.id) && (e.seriesId !== id || e.seasonId !== sid)) await db.set('contests/' + e.id, {seriesId: id, seasonId: sid});
    else if (!picked.has(e.id) && e.seriesId === id) await db.set('contests/' + e.id, {seriesId: ''});
  }
  XEDIT = null; G.toast('Series saved.'); compRedraw?.();
}
async function seriesPatch(sid, xid, patch) {
  const se = seasonById(sid); if (!se) return;
  await G.db().set('seasons/' + sid, {series: seriesList(se).map(x => x.id === xid ? {...x, ...patch} : x)});
}
const nextDay = d => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
async function saveSeason(id, compId) {
  const v = s => ($(s)?.value || '').trim();
  const rec = seasonRecord({name: v('#se-name'), start: v('#se-start'), end: v('#se-end'), published: $('#se-pub')?.checked, points: v('#se-points'), bestN: v('#se-best'), minPct: v('#se-min'), awards: $('#se-awards')?.checked, prizes: $('#se-prizes')?.checked, allAround: $('#se-all')?.checked});
  if (typeof rec === 'string') return G.toast(rec);
  if (!rec.points.length) rec.points = DEFAULT_POINTS;
  if (document.querySelector('.se-cls')) rec.classesOff = [...document.querySelectorAll('.se-cls')].filter(i => !i.checked).map(i => i.value);
  const sid = id || slug(rec.name) + '-' + rand();
  await G.db().set('seasons/' + sid, id ? rec : {...rec, compId, final: false, ts: Date.now(), createdBy: G.user()?.uid || ''}, !id ? false : true);
  SEDIT = null; G.toast('Season saved.');
}

export function compPage(app, unsubs, compId) {
  watchSeasons();
  let scrolled = false;
  let rsOn = false;
  const draw = () => {
    const want = location.hash.split('/')[3] === 's' ? location.hash.split('/')[4] || '' : '';
    if (want && !scrolled) SEASONTAB.scope = location.hash.split('/')[5] || '';
    const c = compById(compId), u = G.user(), staff = isOrgOf(compId);
    if (staff && !TEAMSUB[compId]) { TEAMSUB[compId] = G.db().watchWhere('members', 'compId', compId, l => { TEAM[compId] = l || []; drawTeam(compId); });
      PLANSUB[compId] = G.db().watch('plans/' + compId, p => { PLAN[compId] = p; drawTeam(compId); });
      unsubs.push(() => { TEAMSUB[compId]?.(); PLANSUB[compId]?.(); delete TEAMSUB[compId]; delete PLANSUB[compId]; EDIT = null; }); }
    if (!c) { app.innerHTML = COMPS.length ? '<h1>Competition not found</h1><a href="#/">Back to events</a>' : G.sk(3); return; }
    if (staff) { migrateSeasons(c); migrateClasses(c); seedNumbers(c); watchNumbers(c.id); }
    G.theme(c.theme || ''); readRulesForm(); readRulesetForm();
    if (staff && !rsOn) { rsOn = true; unsubs.push(watchAsks(compId, () => { readClassForm(); compRedraw?.(); })); unsubs.push(watchForComp(compId, !!u?.admin, () => { readClassForm(); compRedraw?.(); })); }
    const vis = e => {const s = seasonById(contestSeasonId(e)); return staff || (e.published && (!s || s.published)); };
    const evs = listOrder((G.contests() || []).filter(e => e.compId === compId && vis(e)));
    const when = SEASONVIEW['k:' + compId] || 'current', groups = seasonGroups(compId, evs, when, staff);
    const card = e => `<a class="card ev" href="#/c/${e.id}/info"><div class="band"></div><div class="in"><h3>${esc(e.name)} ${e.published ? '' : '<span class="pill w">draft</span>'}${regState(e).open ? '<span class="pill">registration open</span>' : ''}</h3><div class="sub">${esc(G.dateStr(e) || 'Dates coming soon')}${e.countsSeason === false ? ' \u00b7 doesn\u2019t count toward the season' : ''}${staff && !e.seasonId && !contestSeriesId(e) && seasonsOnDate(seasonsOf(compId), eventStart(e)).length > 1 ? ' <span class="pill w">pick its season in Setup</span>' : ''}</div></div></a>`;
    const pickable = bucketSeasons(seasonsOf(compId), today(), {staff}), standList = [...pickable.current, ...pickable.past, ...pickable.future];
    const se = seasonById(want) && standList.some(x => x.id === want) ? seasonById(want) : seasonById(SEASONTAB.sid) && standList.some(x => x.id === SEASONTAB.sid) ? seasonById(SEASONTAB.sid) : standList[0] || null;
    app.innerHTML = `<div class="hero"><button class="btn sm sharebtn" data-a="share" data-k="k" data-id="${esc(c.id)}"><i aria-hidden="true">\u21AA</i> Share</button><div class="kicker">Competition</div><h1>${G.titleHtml({name: c.name, theme: c.theme})}</h1><div class="where">${esc(c.where || '')}</div></div>
    ${c.about ? `<p>${esc(c.about)}</p>` : ''}${c.website ? `<p><a href="${esc(/^https?:/.test(c.website) ? c.website : 'https://' + c.website)}" target="_blank" rel="noopener">${esc(c.website)}</a></p>` : ''}
    <h2>Events</h2>${staff ? '<button class="btn pri" data-o="newevent">+ New event</button>' : ''}
    ${seasonPicker('k:' + compId, when)}
    ${groups.map(g => seasonHead(g.season) + (seasonBody('k:' + compId, g, doneOr(card, when)) || '<p class="muted">No events in this season yet.</p>')).join('') || `<div class="empty">No ${when} events.</div>`}
    ${myRegsHTML(compId)}
    ${sponsorStrip(compId)}${staff ? `<p><a class="btn" href="#/k/${esc(compId)}/sponsors">Sponsors and Sponsor access</a></p>` : ''}
    <h2 id="standings">Season standings</h2>${standList.length > 1 ? `<label class="f2"><select data-ochg="seasonsel" aria-label="Season for standings">${standList.map(x => `<option value="${esc(x.id)}" ${se?.id === x.id ? 'selected' : ''}>${esc(x.name)} (${seasonStatus(x, today())})</option>`).join('')}</select></label>` : se ? `<p class="sub">${esc(se.name)} \u00b7 ${esc(rangeText(se))}</p>` : ''}<div id="season"></div>
    ${staff ? generalRulesCard(c) + pushCard(c, 'rules') + classesCard(c) + pushCard(c, 'classes') + rulesetsCard(c) + numbersCard(c) + walkLinksCard(c) + returningCard(c, unsubs) + seasonsCard(c) + `<h2>Team</h2><div id="team">${teamHTML(c)}</div>` + compSettings(c) : ''}`;
    loadSeason(c, se, (G.contests() || []).filter(e => e.compId === compId));
    if (want && !scrolled) { scrolled = true; setTimeout(() => document.getElementById('standings')?.scrollIntoView(), 50); }
  };
  const live = () => { readClassForm(); draw(); };   // other people's changes: keep what is typed in the class form
  draw(); unsubs.push(onComps(live)); unsubs.push(G.onContests(live)); unsubs.push(watchSponsors(compId)); unsubs.push(onSponsors(id => { if (id === compId) live(); }));
  compRedraw = draw; unsubs.push(() => { compRedraw = null; GRDRAFT = null; PUSH = null; });
}
let compRedraw = null;
// ---- Manage > Classes (organizers): the competition's class list ----
// The first list is built once from the competition's events (one class per name) and each event class is linked to it.
let migratingClasses = new Set();
async function migrateClasses(c) {
  if (migratingClasses.has(c.id) || c.classesMigrated || (c.classes || []).length) return;
  const evs = (G.contests() || []).filter(e => e.compId === c.id); if (!evs.some(e => (e.classes || []).length)) return;
  migratingClasses.add(c.id);
  const list = compClassesFrom(evs.map(e => ({...e, _start: eventStart(e)}))), byName = new Map(list.map(x => [normName(x.name), x.id])), db = G.db();
  try {
    await db.set('competitions/' + c.id, {classes: list, classesMigrated: true});
    for (const e of evs) if ((e.classes || []).some(k => !k.compClassId && byName.has(normName(k.name))))
      await db.set('contests/' + e.id, {classes: e.classes.map(k => k.compClassId || !byName.has(normName(k.name)) ? k : {...k, compClassId: byName.get(normName(k.name))})});
  } catch (e) { migratingClasses.delete(c.id); console.warn('class list', e); }
}
let CLDRAFT = null;   // [compId, list] while the class list is being edited
function classesCard(c) {
  const list = CLDRAFT?.[0] === c.id ? CLDRAFT[1] : c.classes || [], editing = CLDRAFT?.[0] === c.id;
  return `<div class="card" id="classesadmin"><h3>Classes</h3><p class="sub">Every class this competition runs, with its default fees and rules. Each season can switch classes off, and each event picks its classes on its Setup (and sets its own course, driver limit and fee changes). A class an event adds that isn\u2019t on this list, or that its season has off, is event-only: it doesn\u2019t count toward standings unless you tick that on the event.</p>
    ${editing ? list.map((k, i) => `<div class="card clrow"><div class="row"><input type="text" class="grow cl-name" data-i="${i}" maxlength="60" value="${esc(k.name)}" placeholder="Class name"><button class="rm" data-o="cldel" data-i="${i}">remove</button></div>
      <div class="row wrap"><label class="f2">18+ $<input type="number" min="0" class="cl-fa" data-i="${i}" value="${Number(k.feeAdult) || 0}"></label><label class="f2">17 &amp; under $<input type="number" min="0" class="cl-fy" data-i="${i}" value="${Number(k.feeYoung) || 0}"></label></div>
      ${fitFields(k, i)}
      <label class="f">Rules</label><textarea class="cl-rules" data-i="${i}" rows="2">${esc(k.rules || '')}</textarea></div>`).join('') + `<div class="row"><button class="btn sm" data-o="cladd">+ Add class</button></div><div class="row" style="margin-top:8px"><button class="btn pri" data-o="clsave" data-c="${esc(c.id)}">Save classes</button><button class="btn" data-o="clcancel">Cancel</button></div>`
      : `${list.length ? `<div class="cllist">${list.map(k => `<div class="row seasonrow"><div class="grow"><b>${esc(k.name)}</b><div class="sub">${classFitText(k)}</div><div class="sub">$${Number(k.feeAdult) || 0} (18+) \u00b7 $${Number(k.feeYoung) || 0} (17 and under)</div></div></div>`).join('')}</div>` : '<p class="muted">No classes yet.</p>'}<p><button class="btn" data-o="cledit" data-c="${esc(c.id)}">Edit classes</button>${list.length ? ` <button class="btn" data-o="pushcmp" data-c="${esc(c.id)}" data-k="classes">Compare with events</button>` : ''}</p>`}</div>`;
}
// ---- Manage > General rules (organizers) ----
// competition.generalRules: the rules for every class at every event. Each event keeps its own copy (contest.generalRules),
// which is what drivers see. Until the competition has a copy, the box starts from the next event's.
let GRDRAFT = null;   // [compId, text] while the general rules are being edited
const readRulesForm = () => { const el = $('#gr-text'); if (GRDRAFT && el) GRDRAFT[1] = el.value; };   // a live update redraws the page: keep what was typed
const upcoming = compId => (G.contests() || []).filter(e => { const end = eventDays(e).end; return e.compId === compId && (!end || end >= today()); }).sort((a, b) => (eventStart(a) || '9').localeCompare(eventStart(b) || '9'));
const rulesOf = c => c.generalRules ?? (upcoming(c.id).find(e => e.generalRules)?.generalRules || '');
function generalRulesCard(c) {
  const editing = GRDRAFT?.[0] === c.id, txt = editing ? GRDRAFT[1] : rulesOf(c), own = c.generalRules !== undefined;
  return `<div class="card" id="genrules"><h3>General rules</h3><p class="sub">Rules for every class at every event. New events start with these. When you save, you pick which upcoming events to update.</p>
    ${editing ? `<textarea id="gr-text" rows="12" maxlength="8000" aria-label="General rules">${esc(txt)}</textarea><div class="row" style="margin-top:8px"><button class="btn pri" data-o="grsave" data-c="${esc(c.id)}">Save general rules</button><button class="btn" data-o="grcancel">Cancel</button></div>`
      : `${txt ? `${own ? '' : '<p class="sub">Not saved here yet. This is the text from your next event.</p>'}<details><summary>Show the rules</summary><div class="rules">${esc(txt)}</div></details>` : '<p class="muted">No general rules yet.</p>'}<p><button class="btn" data-o="gredit" data-c="${esc(c.id)}">Edit general rules</button>${own ? ` <button class="btn" data-o="pushcmp" data-c="${esc(c.id)}" data-k="rules">Compare with events</button>` : ''}</p>`}</div>`;
}
// ---- Which upcoming events get the change? (lib/pushdown.js) ----
// Shown under the card that was just saved. Events with any score are locked: their rules stay as they were raced.
let PUSH = null;   // {compId, kind, changes, only: which events it is about (none = all), scored: Set, on: {eventId: ticked}, busy}
async function startPush(compId, kind, changes, quiet, only = () => true) {
  const evs = upcoming(compId).filter(only); PUSH = null;
  if (!changes.length || !evs.length) { if (quiet) G.toast('No upcoming events to compare.'); compRedraw?.(); return; }
  const scored = new Set();
  // Scoring also locks once a judge has a card open: their taps are counted against the event's own buttons.
  await Promise.all(evs.map(async e => { try { for (const k of kind === 'scoring' ? ['scores', 'cards'] : ['scores']) if ((await G.db().list(`contests/${e.id}/${k}`)).length) { scored.add(e.id); break; } } catch (x) { scored.add(e.id); } }));
  const rows = pushRows(evs, changes, e => scored.has(e.id));
  if (!rows.some(r => r.todo.length)) { if (quiet) G.toast('Every upcoming event matches.'); compRedraw?.(); return; }
  PUSH = {compId, kind, changes, only, scored, on: Object.fromEntries(rows.map(r => [r.id, r.on])), busy: false};
  compRedraw?.(); setTimeout(() => document.getElementById('pushcard')?.scrollIntoView({block: 'center', behavior: 'smooth'}), 30);
}
const pushNow = () => pushRows(upcoming(PUSH.compId).filter(PUSH.only), PUSH.changes, e => PUSH.scored.has(e.id));
function pushCard(c, kind) {
  if (PUSH?.compId !== c.id || PUSH.kind !== kind) return '';
  const rows = pushNow(), n = rows.filter(r => r.todo.length && !r.locked && PUSH.on[r.id]).length, names = l => l.map(x => esc(x.label)).join('; ');
  return `<div class="card pushcard" id="pushcard"><h3>Update your upcoming events?</h3><p class="sub">Each event keeps its own copy, so nothing changes there until you update it. Fees, courses and driver limits stay as they are on the event.</p>
    ${rows.map(r => { const off = r.locked || !r.todo.length;
      const note = !r.todo.length ? 'Already up to date' : r.locked ? 'Has scores, so it keeps its rules' : `Will change: ${names(r.todo)}`;
      return `<label class="pushrow ${off ? 'off' : ''}"><input type="checkbox" data-push="${esc(r.id)}" ${!off && PUSH.on[r.id] ? 'checked' : ''} ${off || PUSH.busy ? 'disabled' : ''}><span><b>${esc(r.event.name)}</b>${r.event.published ? '' : ' <span class="pill w">draft</span>'}<span class="sub">${note}</span>${!off && r.edited.length ? `<span class="sub warnline">Its wording is different now: ${names(r.edited)}. Updating replaces it.</span>` : ''}</span></label>`; }).join('')}
    <div class="row" style="margin-top:8px"><button class="btn pri" data-o="pushgo" ${n && !PUSH.busy ? '' : 'disabled'}>${PUSH.busy ? 'Updating\u2026' : n ? `Update ${n} event${n > 1 ? 's' : ''}` : 'Pick an event'}</button><button class="btn" data-o="pushno" ${PUSH.busy ? 'disabled' : ''}>Not now</button></div></div>`;
}
async function applyPush() {
  if (!PUSH || PUSH.busy) return;
  const P = PUSH, rows = pushNow().filter(r => r.todo.length && !r.locked && P.on[r.id]); if (!rows.length) return;
  P.busy = true; compRedraw?.();
  let done = 0; const bad = [];
  for (const r of rows) { try { await G.db().set('contests/' + r.id, pushPatch(r.event, r.todo)); done++; } catch (x) { bad.push(r.event.name); } }
  P.busy = false; if (!bad.length && PUSH === P) PUSH = null;
  G.toast(bad.length ? `Could not update ${bad.join(', ')}. Try again.` : `${done} event${done > 1 ? 's' : ''} updated.`); compRedraw?.();
}
document.addEventListener('change', e => { const t = e.target; if (!PUSH || !t.dataset?.push) return; PUSH.on[t.dataset.push] = t.checked; compRedraw?.(); });
// Reads the class form back into the draft (so adding or removing a row keeps what was typed).
const readClassForm = done => { if (!CLDRAFT) return; const v = (cls, i) => document.querySelector(`.${cls}[data-i="${i}"]`)?.value ?? '';
  CLDRAFT[1] = CLDRAFT[1].map((k, i) => (!document.querySelector(`.cl-name[data-i="${i}"]`) ? k : {...k, name: v('cl-name', i), fit: readFit(k, i, done), feeAdult: Number(v('cl-fa', i)) || 0, feeYoung: Number(v('cl-fy', i)) || 0, rules: v('cl-rules', i)})); };

// ---- car numbers (organizers) ----
// The first claims come from past results (first driver with each number in each class); after that drivers claim
// numbers as they register. A holder who stops racing a class is quietly released when an organizer views standings.
const NUMS = {}, NUMSUB = {};
function watchNumbers(compId) { if (NUMSUB[compId]) return; NUMSUB[compId] = G.db().watchWhere('numbers', 'compId', compId, l => { NUMS[compId] = l || []; const el = document.getElementById('numbersadmin'); if (el) el.outerHTML = numbersCard(compById(compId)); }); }
let seeding = new Set();
async function seedNumbers(c) {
  if (seeding.has(c.id) || c.numbersSeeded || !(c.classes || []).length) return;
  const evs = (G.contests() || []).filter(e => e.compId === c.id && (e.classes || []).some(k => k.compClassId)); if (!evs.length) return;
  seeding.add(c.id); const db = G.db();
  try {
    const events = [];
    for (const e of evs) { const runs = await db.list(`contests/${e.id}/runs`).catch(() => []); events.push({date: eventStart(e) || '', classes: e.classes, runs: runs.map(r => ({...r, driver: driverOf(r)}))}); }
    for (const x of seedClaims(events)) { const id = `${c.id}~${x.classId}~${x.num}`; if (!(await db.get('numbers/' + id).catch(() => null))) await db.set('numbers/' + id, {compId: c.id, classId: x.classId, num: x.num, uid: x.uid, holder: x.holder, name: x.name, at: x.date ? Date.parse(x.date + 'T12:00:00Z') : Date.now(), lastAt: Date.now()}, false); }
    await db.set('competitions/' + c.id, {numbersSeeded: true});
  } catch (e) { seeding.delete(c.id); console.warn('numbers', e); }
}
// Releases holders below the keep minimum in this season's results (the season's tables, by class name).
function releaseNumbers(c, se, s) {
  const list = NUMS[c.id]; if (!list?.length || seasonStatus(se, today()) === 'future') return;
  const nameOf = id => (c.classes || []).find(k => k.id === id)?.name || '', table = id => s.byClass.find(k => k.name.trim().toLowerCase() === nameOf(id).trim().toLowerCase());
  const evDates = id => { const t = table(id); return t ? s.events.filter(e => t.rows.some(r => r.perEvent[e.id])).map(e => e.date) : []; };
  const out = lapsed(list, se.start, (id, holder, since) => { const r = table(id)?.rows.find(x => x.driver === holder); return r ? s.events.filter(e => r.perEvent[e.id] && e.date >= since).length : 0; },
    (id, since) => evDates(id).filter(d => d >= since).length);
  out.forEach(x => G.db().del('numbers/' + x.id));
}
function numbersCard(c) {
  const list = (NUMS[c.id] || []).slice().sort((a, b) => String(a.classId).localeCompare(String(b.classId)) || Number(a.num) - Number(b.num));
  const byClass = (c.classes || []).map(k => ({k, l: list.filter(x => x.classId === k.id)})).filter(g => g.l.length);
  return `<div class="card" id="numbersadmin"><h3>Car numbers</h3><p class="sub">Numbers are 1 to 999 and belong to a driver in each class. The first driver to race a number claims it, and keeps it while they race that class (half the season\u2019s events once two are in, 60% after that). Numbers of drivers who stop are released by themselves.</p>
    ${byClass.map(g => `<details><summary><b>${esc(g.k.name)}</b> <span class="sub">${g.l.length} taken</span></summary>${g.l.map(x => `<div class="row seasonrow"><div class="grow"><b>#${esc(x.num)}</b> ${esc(x.name || '')}</div><button class="btn sm" data-o="numfree" data-id="${esc(x.id)}">Release</button></div>`).join('')}</details>`).join('') || '<p class="muted">No numbers claimed yet.</p>'}</div>`;
}

function compSettings(c) {
  const u = G.user();
  return `<div class="card"><h3>Sound pack</h3><p class="sub">The countdown, timer and call sounds for every event in this competition. Upload your own clips or design tones.</p><a class="btn" href="#/k/${c.id}/sounds">Edit sounds</a></div>
  <div class="card"><h3>Competition settings</h3><p class="sub">Only you and the other organizers see this.</p>
  <label class="f">Name</label><input type="text" id="cs-name" maxlength="80" value="${esc(c.name)}">
  <label class="f">Where</label><input type="text" id="cs-where" maxlength="120" value="${esc(c.where || '')}">
  <label class="f">Website</label><input type="text" id="cs-web" maxlength="200" value="${esc(c.website || '')}">
  <label class="f">About</label><textarea id="cs-about" rows="3">${esc(c.about || '')}</textarea>
  <label class="f">Theme for new events</label><select id="cs-theme">${Object.entries(G.themes()).map(([k, v]) => `<option value="${k}" ${(c.theme || '') === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
  <h4 style="margin:14px 0 0">Defaults for new seasons</h4><p class="sub">Each season keeps its own copy; change a season\u2019s own settings under Seasons above.</p>
  <label class="f">Points by place</label><input type="text" id="cs-points" value="${esc((c.points?.length ? c.points : DEFAULT_POINTS).join(', '))}">
  <label class="f">Events that count</label><select id="cs-best"><option value="0" ${!Number(c.bestN) ? 'selected' : ''}>Every event</option>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option value="${n}" ${Number(c.bestN) === n ? 'selected' : ''}>Each driver's best ${n}</option>`).join('')}</select>
  <label class="f" style="font-weight:400"><input type="checkbox" id="cs-awards" ${c.seasonAwards ? 'checked' : ''}> Show season champions</label>
  <button class="btn pri" data-o="savecomp" data-id="${c.id}">Save</button>
  ${u?.admin ? `<p class="sub" style="margin-top:14px">Delete this competition: it must have no events left. Delete or move its events first.</p><button class="btn warn sm" data-o="delcomp" data-id="${c.id}">Delete competition\u2026</button>` : ''}</div>`;
}
async function saveComp(id) {
  const v = s => ($(s)?.value || '').trim(), name = v('#cs-name'); if (name.length < 2) return G.toast('Enter a name.');
  const points = v('#cs-points').split(/[,\s]+/).map(Number).filter(n => Number.isFinite(n) && n >= 0).slice(0, 50);
  await G.db().set('competitions/' + id, {name, where: v('#cs-where'), website: v('#cs-web'), about: v('#cs-about'), theme: $('#cs-theme').value, points: points.length ? points : DEFAULT_POINTS, bestN: Number($('#cs-best').value) || 0, seasonAwards: !!$('#cs-awards')?.checked}); Object.keys(SEASON).forEach(k => delete SEASON[k]); G.toast('Saved.');
}
// ---------- team: organizers and moderators ----------
// TEAM[compId] = the competition's member records; PLAN[compId] = its plan; EDIT = the moderator being edited.
const TEAM = {}, TEAMSUB = {}, PLAN = {}, PLANSUB = {};
let EDIT = null, TIERS = null;
const fmtDay = ms => new Date(ms).toLocaleDateString([], {month: 'short', day: 'numeric', year: 'numeric'});
function compEvents(compId) { return (G.contests() || []).filter(e => e.compId === compId).sort((a, b) => (eventStart(b) || '').localeCompare(eventStart(a) || '')); }
function drawTeam(compId) { const el = document.getElementById('team'), c = compById(compId); if (el && c) el.innerHTML = teamHTML(c); }
function modSummary(m, evs) {
  const jobs = (m.perms || []).map(permLabel), now = Date.now();
  const scope = m.events?.length ? m.events.map(id => evs.find(e => e.id === id)?.name || 'an event').join(', ') : 'All events';
  const end = m.until ? (now >= m.until ? '<span class="pill w">access ended</span>' : `until ${fmtDay(m.until)}`) : '';
  return `${jobs.length ? esc(jobs.slice(0, 4).join(', ')) + (jobs.length > 4 ? ` +${jobs.length - 4}` : '') : 'No jobs yet'}<br>${esc(scope)}${end ? ' \u00b7 ' + end : ''}`;
}
function teamHTML(c) {
  const u = G.user(), me = String(u?.email || '').toLowerCase(), list = TEAM[c.id] || [], evs = compEvents(c.id);
  const orgs = list.filter(m => m.role === 'organizer').sort((a, b) => a.email.localeCompare(b.email));
  const mods = list.filter(m => m.role === 'moderator').sort((a, b) => a.email.localeCompare(b.email));
  const plan = PLAN[c.id];
  return `<div class="card"><h3>Organizers</h3><p class="sub">Organizers run everything for this competition: events, setup, scoring, prizes, money and the team.</p>
    ${orgs.map(m => `<div class="row tmrow"><span class="grow">${esc(m.name ? m.name + ' \u00b7 ' : '')}${esc(m.email)}${m.email === me ? ' <span class="sub">(you)</span>' : ''}</span>${u?.admin ? `<button class="rm" data-o="rmorg" data-e="${esc(m.email)}" data-id="${c.id}">remove</button>` : ''}</div>`).join('') || '<p class="muted">No organizers yet.</p>'}
    ${u?.admin ? `<div class="row"><input type="email" id="tm-org" class="grow" placeholder="name@example.com" aria-label="New organizer's email"><button class="btn" data-o="addorg" data-id="${c.id}">Add organizer</button></div>`
      : `<details class="tmreq"><summary>Request a co-organizer</summary><p class="sub">An admin reviews the request. Once approved, they get full organizer access.</p>
        <label class="f" for="tm-coemail">Their sign-in email</label><input type="email" id="tm-coemail" placeholder="name@example.com">
        <label class="f" for="tm-coname">Their name</label><input type="text" id="tm-coname" maxlength="60">
        <label class="f" for="tm-conote">Note for the admin <span class="muted">(optional)</span></label><textarea id="tm-conote" rows="2" maxlength="500"></textarea>
        <button class="btn" data-o="coreq" data-id="${c.id}">Send request</button></details>`}</div>
  <div class="card"><h3>Moderators</h3><p class="sub">Helpers for contest day. They only get the jobs you switch on, and can never change setup, classes, fees, scoring rules, prizes or sponsors, or add other moderators.</p>
    ${mods.map(m => `<div class="row tmrow ${EDIT?.email === m.email ? 'on' : ''}"><div class="grow"><b>${esc(m.name || m.email)}</b>${m.name ? ` <span class="sub">${esc(m.email)}</span>` : ''}<div class="sub">${modSummary(m, evs)}</div></div><button class="btn sm" data-o="tmedit" data-e="${esc(m.email)}" data-id="${c.id}">Edit</button></div>`).join('') || '<p class="muted">No moderators yet.</p>'}
    ${EDIT && EDIT.compId === c.id ? modEditor(c, evs) : `<button class="btn pri" data-o="tmnew" data-id="${c.id}">+ Add a moderator</button>`}</div>
  ${plan ? planCard(c, plan, evs) : ''}`;
}
const sw = (on, label, attrs) => `<button type="button" class="sw ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="${esc(label)}" ${attrs}><i></i></button>`;
function modEditor(c, evs) {
  const E = EDIT, pre = presetOf(E.perms), upcoming = evs.filter(e => (eventDays(e).end || eventStart(e) || '9999') >= new Date().toISOString().slice(0, 10) || E.events.includes(e.id));
  return `<div class="tmedit"><h3>${E.existing ? 'Edit ' + esc(E.name || E.email) : 'Add a moderator'}</h3>
    ${E.existing ? '' : `<label class="f" for="tm-email">Their sign-in email</label><input type="email" id="tm-email" data-tm="email" value="${esc(E.email)}" placeholder="name@example.com">`}
    <label class="f" for="tm-name">Name <span class="muted">(shown to other organizers)</span></label><input type="text" id="tm-name" data-tm="name" maxlength="60" value="${esc(E.name)}">
    <div class="sec">Start from a preset</div><div class="row wrap">${PRESETS.map(p => `<button type="button" class="chip ${pre === p.id ? 'on' : ''}" data-o="tmpreset" data-v="${p.id}">${esc(p.label)}</button>`).join('')}<button type="button" class="chip" data-o="tmpreset" data-v="">Clear all</button></div>
    ${PERM_GROUPS.map(([g, ps]) => `<div class="sec">${esc(g)}</div>${ps.map(p => `<div class="row tmperm"><div class="grow"><b>${esc(p.label)}</b>${p.risky ? ' <span class="pill w">sensitive</span>' : ''}<div class="sub">${esc(p.desc)}</div></div>${sw(E.perms.includes(p.id), p.label, `data-o="tmperm" data-v="${p.id}"`)}</div>`).join('')}`).join('')}
    <div class="sec">Which events</div>
    <div class="row wrap"><button type="button" class="chip ${E.events.length ? '' : 'on'}" data-o="tmevall">All events</button>${upcoming.map(e => `<button type="button" class="chip ${E.events.includes(e.id) ? 'on' : ''}" data-o="tmev" data-v="${e.id}">${esc(e.name)}</button>`).join('')}</div>
    <div class="sec">Access ends</div>
    <select data-tm="end" aria-label="Access ends">${E.events.length ? `<option value="events" ${E.end === 'events' ? 'selected' : ''}>When the chosen events end</option>` : ''}<option value="date" ${E.end === 'date' ? 'selected' : ''}>On a date</option><option value="never" ${E.end === 'never' ? 'selected' : ''}>Never (until removed)</option></select>
    ${E.end === 'date' ? `<input type="date" data-tm="date" value="${esc(E.date || '')}" aria-label="Last day of access">` : ''}
    <div class="row" style="margin-top:12px"><button class="btn pri" data-o="tmsave" data-id="${c.id}">Save</button><button class="btn" data-o="tmcancel" data-id="${c.id}">Cancel</button>${E.existing ? `<button class="btn warn sm" style="margin-left:auto" data-o="tmrm" data-id="${c.id}">Remove</button>` : ''}</div></div>`;
}
function editFrom(c, m) {
  const until = m?.until || 0, evs = m?.events || [];
  EDIT = {compId: c.id, existing: !!m, email: m?.email || '', name: m?.name || '', perms: [...(m?.perms || [])], events: [...evs],
    end: !until ? 'never' : evs.length && Math.abs(until - untilAfter(evs.map(id => eventDays(compEvents(c.id).find(e => e.id === id) || {}).end).filter(Boolean))) < 60e3 ? 'events' : 'date',
    date: until ? new Date(until - 864e5).toISOString().slice(0, 10) : ''};
}
// Typing in the editor is kept, so a live update elsewhere doesn't wipe it.
document.addEventListener('input', e => { const f = e.target.dataset?.tm; if (EDIT && f) { EDIT[f] = e.target.value; } });
// The Season dropdowns (Home, competition page) and the standings season picker.
document.addEventListener('change', e => {
  const t = e.target.closest?.('[data-ochg]'); if (!t) return;
  if (t.dataset.ochg === 'seasonsort') { SEASONVIEW['sort:' + t.dataset.id] = t.value; listeners.forEach(f => { try { f(COMPS); } catch (x) {} }); }
  if (t.dataset.ochg === 'seasonwhen') { SEASONVIEW[t.dataset.id] = t.value; listeners.forEach(f => { try { f(COMPS); } catch (x) {} }); }
  if (t.dataset.ochg === 'seasonsel') { SEASONTAB.sid = t.value; SEASONTAB.v = '0'; SEASONTAB.scope = ''; if (location.hash.includes('/s/')) history.replaceState(null, '', location.hash.replace(/\/s\/[^/]*/, '')); compRedraw?.(); }
});
document.addEventListener('change', e => { const f = e.target.dataset?.tm; if (EDIT && (f === 'end' || f === 'date')) { EDIT[f] = e.target.value; drawTeam(EDIT.compId); } });
async function teamClick(t, a) {
  const db = G.db(), compId = t.dataset.id || EDIT?.compId, c = compById(compId), me = G.user();
  if (a === 'addorg') { const em = ($('#tm-org')?.value || '').trim(); if (!validEmail(em)) return G.toast('Enter a valid email.'); await addOrganizer(compId, em); G.toast(`${em} is now an organizer once they sign in with that email.`); return; }
  if (a === 'rmorg') { const em = t.dataset.e, n = (TEAM[compId] || []).filter(m => m.role === 'organizer').length;
    if (n <= 1) return G.toast('A competition needs at least one organizer.'); if (!confirm(`Remove ${em} as an organizer?`)) return; await db.del('members/' + memberId(em, compId)); return; }
  if (a === 'coreq') {
    const em = ($('#tm-coemail')?.value || '').trim().toLowerCase(), nm = ($('#tm-coname')?.value || '').trim(), note = ($('#tm-conote')?.value || '').trim();
    if (!validEmail(em)) return G.toast('Enter their sign-in email.');
    const id = 'coorg-' + rand() + rand();
    try { await db.set('applications/' + id, {kind: 'coorg', compId, compName: c?.name || '', inviteEmail: em, inviteName: nm.slice(0, 60), about: note.slice(0, 500), name: me.name || '', uid: me.uid, email: me.email, status: 'pending', ts: Date.now()}, false); }
    catch (e) { return G.toast('Could not send: ' + (e.message || e)); }
    post('/api/apply', {appId: id}); G.toast('Request sent. You\u2019ll get an email when it\u2019s reviewed.'); drawTeam(compId); return;
  }
  if (a === 'tmnew') { editFrom(c, null); drawTeam(compId); return; }
  if (a === 'tmedit') { editFrom(c, (TEAM[compId] || []).find(m => m.email === t.dataset.e && m.role === 'moderator')); drawTeam(compId); return; }
  if (!EDIT) return;
  if (a === 'tmcancel') { EDIT = null; drawTeam(compId); return; }
  if (a === 'tmpreset') { EDIT.perms = [...(PRESETS.find(p => p.id === t.dataset.v)?.perms || [])]; }
  else if (a === 'tmperm') { const v = t.dataset.v; EDIT.perms = EDIT.perms.includes(v) ? EDIT.perms.filter(x => x !== v) : [...EDIT.perms, v]; }
  else if (a === 'tmevall') { EDIT.events = []; if (EDIT.end === 'events') EDIT.end = 'never'; }
  else if (a === 'tmev') { const v = t.dataset.v; EDIT.events = EDIT.events.includes(v) ? EDIT.events.filter(x => x !== v) : [...EDIT.events, v]; if (EDIT.events.length && EDIT.end === 'never' && !EDIT.existing) EDIT.end = 'events'; if (!EDIT.events.length && EDIT.end === 'events') EDIT.end = 'never'; }
  else if (a === 'tmrm') { const em = EDIT.email; if (!confirm(`Remove ${EDIT.name || em} as a moderator? They lose access right away.`)) return; await db.del('members/' + memberId(em, compId)); EDIT = null; G.toast('Moderator removed.'); drawTeam(compId); return; }
  else if (a === 'tmsave') {
    const days = EDIT.events.map(id => eventDays(compEvents(compId).find(e => e.id === id) || {}).end).filter(Boolean);
    const until = EDIT.end === 'events' ? untilAfter(days) : EDIT.end === 'date' && EDIT.date ? untilAfter([EDIT.date]) : 0;
    if (EDIT.end === 'date' && !EDIT.date) return G.toast('Pick the last day of access.');
    const em = String(EDIT.email || '').trim().toLowerCase();
    if (!EDIT.existing && (TEAM[compId] || []).some(m => m.email === em)) return G.toast('That person is already on the team.');
    const r = memberRecord({email: em, compId, role: 'moderator', perms: EDIT.perms, events: EDIT.events, until, name: EDIT.name, addedBy: me.email});
    if (typeof r === 'string') return G.toast(r);
    try { await db.set('members/' + memberId(em, compId), r, false); } catch (e) { return G.toast('Could not save: ' + (e.message || e)); }
    G.toast(EDIT.existing ? 'Saved.' : `${em} can help once they sign in with that email.`); EDIT = null; drawTeam(compId); return;
  }
  else if (['plansave', 'tiersave', 'tieradd'].includes(a)) return planClick(t, a);
  drawTeam(compId);
}

// ---------- plans ----------
// Organizers see their plan and how big their events are; only admins change plans (Admin > Plans).
function planCard(c, plan, evs) {
  const lim = limitsOf(plan, TIERS), tier = (TIERS || DEFAULT_TIERS).find(t => t.id === plan.tier);
  const recent = evs.slice(0, 3).map(e => `<div class="row tmrow"><span class="grow">${esc(e.name)}</span><span class="sub" data-usage="${e.id}">\u2026</span></div>`).join('');
  setTimeout(() => evs.slice(0, 3).forEach(e => usageInto(e, lim)), 0);
  return `<div class="card"><h3>Plan</h3><p><b>${esc(tier?.name || plan.tier || 'Beta (free)')}</b>${plan.status === 'lapsed' ? ' <span class="pill w">lapsed</span>' : ''}${plan.founding ? ' <span class="pill">founding organizer</span>' : ''}</p>
    <p class="sub">${LIMIT_KEYS.map(k => `${esc(k.label)}: ${Number(lim[k.id]) ? Number(lim[k.id]) : 'no limit'}`).join(' \u00b7 ')}</p>${recent ? `<div class="sec">Recent events</div>${recent}` : ''}</div>`;
}
async function usageInto(e, lim) {
  try {
    const u = eventUsage(await G.db().list(`contests/${e.id}/entries`)), lv = usageLevel(u.drivers, Number(lim.drivers) || 0), el = document.querySelector(`[data-usage="${e.id}"]`); if (!el) return;
    el.innerHTML = `${u.drivers} driver${u.drivers === 1 ? '' : 's'}${lim.drivers ? ` of ${lim.drivers}` : ''} \u00b7 ${u.checkedIn} checked in${lv.level !== 'ok' ? ` <span class="pill w">${lv.level === 'over' ? 'over the plan' : lv.pct + '%'}</span>` : ''}`;
  } catch (x) {}
}
// Admin > Plans: tier presets (data, editable) and each competition's plan.
function plansAdmin(unsubs) {
  let plans = [];
  const draw = () => { const el = $('#adm'); if (!el) return; const tiers = TIERS || DEFAULT_TIERS;
    el.innerHTML = `<p class="sub">Nobody is charged yet. Every competition starts on the free beta plan. Limits are soft: going over warns the organizer and never turns a driver away. Blank or 0 means no limit.</p>
    <h2>Tier presets</h2>${tiers.map((t, i) => `<div class="card"><div class="row wrap"><input type="text" data-tier="${i}" data-k="name" value="${esc(t.name)}" aria-label="Tier name" class="grow"><span class="sub">${esc(t.id)}</span></div>
      <div class="row wrap">${LIMIT_KEYS.map(k => `<label class="sub">${esc(k.label)} <input type="number" min="0" style="width:90px" data-tier="${i}" data-k="${k.id}" value="${Number(t.limits?.[k.id]) || ''}"></label>`).join('')}</div>
      <input type="text" data-tier="${i}" data-k="note" value="${esc(t.note || '')}" placeholder="Note" aria-label="Note"></div>`).join('')}
    <div class="row"><button class="btn" data-o="tieradd">+ Add a tier</button><button class="btn pri" data-o="tiersave">Save tiers</button></div>
    <h2>Competitions</h2>${COMPS.map(c => { const p = plans.find(x => x.id === c.id) || {};
      return `<div class="card"><h3>${esc(c.name)}</h3><div class="row wrap">
        <label class="sub">Tier <select data-plan="${c.id}" data-k="tier">${tiers.map(t => `<option value="${esc(t.id)}" ${p.tier === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
        <label class="sub">Kind <select data-plan="${c.id}" data-k="kind">${[['beta', 'Beta (free)'], ['oneoff', 'One-off'], ['sub', 'Subscription'], ['custom', 'Custom']].map(([v, l]) => `<option value="${v}" ${(p.kind || 'beta') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="sub">Status <select data-plan="${c.id}" data-k="status">${['active', 'lapsed'].map(v => `<option ${(p.status || 'active') === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="sub">One-off events left <input type="number" min="0" style="width:70px" data-plan="${c.id}" data-k="eventsLeft" value="${Number(p.eventsLeft) || 0}"></label></div>
        <div class="row wrap"><span class="sub">Custom limits (override the tier):</span>${LIMIT_KEYS.map(k => `<label class="sub">${esc(k.label)} <input type="number" min="0" style="width:80px" data-plan="${c.id}" data-k="lim.${k.id}" value="${p.limits?.[k.id] ?? ''}"></label>`).join('')}</div>
        <p class="sub">${p.founding ? 'Founding organizer \u00b7 ' : ''}${p.joinedAt ? 'joined ' + fmtDay(p.joinedAt) : 'no plan record yet'}</p>
        <button class="btn sm pri" data-o="plansave" data-id="${c.id}">Save plan</button></div>`; }).join('')}`; };
  unsubs.push(G.db().watch('plans', l => { plans = l || []; draw(); }));
  unsubs.push(G.db().watch('config/tiers', d => { TIERS = d?.list?.length ? d.list : null; draw(); }));
  const off = onComps(draw); G.addUnsub(off); draw();
}
async function planClick(t, a) {
  const db = G.db();
  if (a === 'tieradd') { const name = await ask({title: 'New tier', message: 'Tier name:', ok: 'Add'}); if (!name?.trim()) return; TIERS = [...(TIERS || DEFAULT_TIERS), {id: slug(name), name: name.trim(), limits: {}, note: ''}]; return db.set('config/tiers', {list: TIERS}, false); }
  if (a === 'tiersave') {
    const list = (TIERS || DEFAULT_TIERS).map((x, i) => { const v = k => document.querySelector(`[data-tier="${i}"][data-k="${k}"]`)?.value ?? '';
      return {id: x.id, name: v('name').trim() || x.name, note: v('note').trim(), limits: Object.fromEntries(LIMIT_KEYS.map(k => [k.id, Math.max(0, Number(v(k.id)) || 0)]).filter(([, n]) => n))}; });
    await db.set('config/tiers', {list}, false); G.toast('Tiers saved.'); return;
  }
  if (a === 'plansave') {
    const id = t.dataset.id, v = k => document.querySelector(`[data-plan="${id}"][data-k="${k}"]`)?.value ?? '';
    const limits = Object.fromEntries(LIMIT_KEYS.map(k => [k.id, v('lim.' + k.id)]).filter(([, n]) => n !== '').map(([k, n]) => [k, Math.max(0, Number(n) || 0)]));
    const {id: _i, ...old} = (await db.get('plans/' + id)) || betaPlan();
    await db.set('plans/' + id, {...old, tier: v('tier'), kind: v('kind'), status: v('status'), eventsLeft: Math.max(0, Number(v('eventsLeft')) || 0), limits}, false);
    G.toast('Plan saved.');
  }
}

// New event under a competition: copies classes, courses, scoring and rules from its latest event.
async function newEvent(compId) {
  const gate = canAddEvent(PLAN[compId] || null, TIERS, (G.contests() || []).filter(e => e.compId === compId));
  if (!gate.ok && !G.user()?.admin) return G.toast(gate.why);
  const c = compById(compId), last = (G.contests() || []).filter(e => e.compId === compId).sort((a, b) => (eventStart(b) || '').localeCompare(eventStart(a) || ''))[0];
  const keep = ['tz', 'location', 'about', 'courses', 'classes', 'generalRules', 'timeLimitSec', 'timePenalty', 'pointOut', 'dnfScore', 'timeoutRule', 'scoreButtons', 'gateScoring', 'bonusAfter', 'courseOpenAt', 'scoringSummary', 'ruleset', 'requireTech', 'deckSize', 'judgesPerRun', 'theme', 'accent', 'bannerUrl', 'playlistUrl', 'regForm', 'formLinked'];
  const base = last ? Object.fromEntries(keep.filter(k => last[k] !== undefined).map(k => [k, last[k]])) : {};
  const scoring = await defaultScoring(c);   // the competition's default ruleset, if it has one
  await G.newContest({...base, ...(scoring || {}), ...(c?.generalRules !== undefined ? {generalRules: c.generalRules} : {}), compId, theme: c?.theme ?? base.theme ?? '', name: (c?.name || 'New event') + ' – new event'}, last?.id);
}

export async function orgClick(e) {
  const t = e.target.closest('[data-o]'); if (!t) return;
  if (t.dataset.o === 'admreload') { e.preventDefault(); location.reload(); return; }
  if (t.dataset.o === 'seasonfinal') { await G.db().set('seasons/' + t.dataset.id, {final: !!t.dataset.v, finalAt: t.dataset.v ? Date.now() : 0}); return; }
  if (t.dataset.o === 'season') { SEASONTAB.v = t.dataset.v; if (lastSeason) loadSeason(...lastSeason); return; }
  if (t.dataset.o === 'seasonedit') { SEDIT = t.dataset.id || null; compRedraw?.(); if (SEDIT) setTimeout(() => document.querySelector('.seasonform')?.scrollIntoView({block: 'nearest'}), 30); return; }
  if (t.dataset.o === 'numfree') { if (confirm('Release this number? Its driver can claim it again by registering, unless someone else does first.')) await G.db().del('numbers/' + t.dataset.id); return; }
  if (t.dataset.o === 'cledit') { CLDRAFT = [t.dataset.c, JSON.parse(JSON.stringify(compById(t.dataset.c)?.classes || []))]; compRedraw?.(); return; }
  if (t.dataset.o === 'clcancel') { CLDRAFT = null; compRedraw?.(); return; }
  if (t.dataset.o === 'cladd') { readClassForm(); CLDRAFT[1].push({id: '', name: '', scale: '', feeAdult: 10, feeYoung: 5, rules: ''}); compRedraw?.(); setTimeout(() => [...document.querySelectorAll('.cl-name')].pop()?.focus(), 30); return; }
  if (t.dataset.o === 'cldel') { readClassForm(); const k = CLDRAFT[1][Number(t.dataset.i)]; if (k?.id && !confirm(`Remove ${k.name || 'this class'} from the competition? Events that already run it keep it as an event-only class.`)) return; CLDRAFT[1].splice(Number(t.dataset.i), 1); compRedraw?.(); return; }
  if (t.dataset.o === 'clsave') { const gap = fitGap(); if (gap) return G.toast(gap); readClassForm(true); const list = compClassList(CLDRAFT[1]); if (typeof list === 'string') return G.toast(list);
    const ids = new Set(); list.forEach(k => { let id = k.id, n = 2; while (ids.has(id)) id = k.id + '-' + n++; k.id = id; ids.add(id); });
    const before = compById(t.dataset.c)?.classes || [];
    try { await G.db().set('competitions/' + t.dataset.c, {classes: list, classesMigrated: true}); CLDRAFT = null; G.toast('Classes saved.'); } catch (x) { G.toast('Could not save: ' + (x.message || x)); return; }
    clearSeasonCache(); await startPush(t.dataset.c, 'classes', classChanges(before, list)); return; }
  if (t.dataset.o === 'gredit') { const c = compById(t.dataset.c); if (!c) return; GRDRAFT = [c.id, rulesOf(c)]; compRedraw?.(); $('#gr-text')?.focus({preventScroll: true}); return; }
  if (t.dataset.o === 'grcancel') { GRDRAFT = null; compRedraw?.(); return; }
  if (t.dataset.o === 'grsave') { const c = compById(t.dataset.c); if (!c) return; readRulesForm(); const from = rulesOf(c), to = GRDRAFT[1].trim().slice(0, 8000);
    try { await G.db().set('competitions/' + c.id, {generalRules: to}); GRDRAFT = null; G.toast('General rules saved.'); } catch (x) { G.toast('Could not save: ' + (x.message || x)); return; }
    await startPush(c.id, 'rules', [generalRulesChange(from, to)]); return; }
  if (t.dataset.o === 'pushcmp') { const c = compById(t.dataset.c); if (!c) return;
    await startPush(c.id, t.dataset.k, t.dataset.k === 'rules' ? [generalRulesChange(undefined, c.generalRules || '')] : classChanges(null, c.classes || []), true); return; }
  if (t.dataset.o === 'pushno') { PUSH = null; compRedraw?.(); return; }
  if (t.dataset.o === 'pushgo') { await applyPush(); return; }
  if (t.dataset.o === 'spzadd') { PZADD = t.dataset.k || ''; if (lastSeason) loadSeason(...lastSeason); if (PZADD) setTimeout(() => document.getElementById('spz-title')?.focus(), 30); return; }
  if (t.dataset.o === 'spzsave') { const se = seasonById(t.dataset.se); if (!se) return;
    const rec = seasonPrizeRecord({compId: se.compId, seasonId: se.id, scope: t.dataset.scope, cls: t.dataset.cls, place: t.dataset.pl, title: $('#spz-title')?.value, kind: $('#spz-kind')?.value, value: $('#spz-value')?.value, sponsor: $('#spz-sponsor')?.value});
    if (typeof rec === 'string') return G.toast(rec);
    await G.db().set('seasonPrizes/sp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), rec, false); PZADD = ''; G.toast('Prize added.'); return; }
  if (t.dataset.o === 'spzdel') { if (confirm('Remove this prize?')) await G.db().del('seasonPrizes/' + t.dataset.id); return; }
  if (t.dataset.o === 'spzhold') { await G.db().set('seasons/' + t.dataset.se, {prizeHold: {[t.dataset.k]: !!t.dataset.v}}); return; }
  if (t.dataset.o === 'spzgive') {
    if (!t.dataset.v) { await G.db().set('seasonPrizes/' + t.dataset.id, {given: null}); return; }
    const se = lastSeason?.[1], sc = se && scopeOf(se, SEASONTAB.scope && seriesList(se).some(x => x.id === SEASONTAB.scope) ? SEASONTAB.scope : '');
    const hit = sc && Object.values(SEASON).filter(h => h.scope === sc.id && h.se === se.id).sort((a, b) => b.at - a.at)[0], s = hit?.s; if (!s) return;
    const rows = t.dataset.cls === 'All-around' ? s.overall : s.byClass.find(k => k.name === t.dataset.cls)?.rows || [];
    const w = prizePlaces(rows, tieDecision(se.ties, tieKey(sc.id, t.dataset.cls), titleOf(rows).map(r => r.driver)))[Number(t.dataset.pl)];
    if (!w?.rows?.length) return G.toast('That place has no clear winner yet.');
    await G.db().set('seasonPrizes/' + t.dataset.id, {given: {driver: w.rows.map(r => r.driver).join('|'), name: w.rows.map(r => r.name).join(' and '), at: Date.now()}}); return; }
  if (t.dataset.o === 'seasonscope') { SEASONTAB.scope = t.dataset.v; SEASONTAB.v = '0'; if (lastSeason) loadSeason(...lastSeason); return; }
  if (t.dataset.o === 'seriesfinal') { await seriesPatch(t.dataset.se, t.dataset.x, {final: !!t.dataset.v}); return; }
  if (t.dataset.o === 'seriesedit') { XEDIT = t.dataset.id || null; compRedraw?.(); if (XEDIT) setTimeout(() => document.querySelector('.seriesform')?.scrollIntoView({block: 'nearest'}), 30); return; }
  if (t.dataset.o === 'seriessave') { await saveSeries(t.dataset.se, t.dataset.x); return; }
  if (t.dataset.o === 'seriesdel') { const se = seasonById(t.dataset.se), x = seriesList(se).find(r => r.id === t.dataset.x); if (!x) return;
    const evs = (G.contests() || []).filter(e => e.seriesId === x.id);
    if (!confirm(`Delete the series "${x.name}"?${evs.length ? ` Its ${evs.length} round${evs.length > 1 ? 's' : ''} become one-off events in ${se.name}.` : ''} Results aren\u2019t deleted.`)) return;
    for (const e of evs) await G.db().set('contests/' + e.id, {seriesId: ''});
    await G.db().set('seasons/' + se.id, {series: seriesList(se).filter(r => r.id !== x.id)}); XEDIT = null; G.toast('Series deleted.'); compRedraw?.(); return; }
  if (t.dataset.o === 'tiedecide') { const ids = t.dataset.d.split('|'), how = t.dataset.how, w = t.dataset.w || '';
    const names = ids.length; if (!confirm(how === 'co' ? `Make all ${names} tied drivers co-champions?` : 'Record this driver as the run-off winner and champion?')) return;
    try { await G.db().set('seasons/' + t.dataset.se, {ties: {[t.dataset.k]: {how, winner: how === 'runoff' ? w : '', drivers: ids, by: publicName(), at: Date.now()}}}); G.toast('Tie decided.'); clearSeasonCache(); }
    catch (x) { G.toast('Could not save: ' + (x.message || x)); } return; }
  if (t.dataset.o === 'tieclear') { if (!confirm('Undo this tie decision? The title shows as tied again until you decide.')) return;
    await G.db().set('seasons/' + t.dataset.se, {ties: {[t.dataset.k]: {how: '', winner: '', drivers: [], by: publicName(), at: Date.now()}}}); clearSeasonCache(); return; }
  if (t.dataset.o === 'seasonsave') { await saveSeason(t.dataset.id, t.dataset.c); return; }
  if (t.dataset.o === 'seasondel') { const s = seasonById(t.dataset.id), n = (G.contests() || []).filter(e => e.seasonId === t.dataset.id).length;
    if (!s || !confirm(`Delete the season "${s.name}"?${n ? ` Its ${n} event${n > 1 ? 's' : ''} will go in whichever season ${n > 1 ? 'their dates fall' : 'its date falls'} in, or none.` : ''} Results aren’t deleted.`)) return;
    for (const e of (G.contests() || []).filter(e => e.seasonId === t.dataset.id)) await G.db().set('contests/' + e.id, {seasonId: ''});
    await G.db().del('seasons/' + t.dataset.id); SEDIT = null; G.toast('Season deleted.'); return; }
  const a = t.dataset.o, db = G.db();
  if (a === 'apply') sendApplication();
  else if (a === 'approve' || a === 'decline') (a === 'approve' ? approve : decline)(t.dataset.id, APPS);
  else if (a === 'newcomp') { const name = await ask({title: 'New competition', message: 'Competition name:', ok: 'Next'}); if (!name?.trim()) return; const email = await ask({title: 'New competition', message: 'Organizer\u2019s sign-in email (you can add more later):', value: G.user().email, ok: 'Create'}); if (!email?.trim()) return;
    if (!validEmail(email)) return G.toast('Enter a valid email.');
    const id = slug(name) + '-' + rand(); await db.set('competitions/' + id, {name: name.trim(), about: '', where: '', website: '', theme: '', status: 'active', createdBy: G.user().uid, ts: Date.now()}, false);
    await addOrganizer(id, email); location.hash = '#/k/' + id; }
  else if (a === 'newevent') newEvent(location.hash.split('/')[2]);
  else if (a === 'savecomp') saveComp(t.dataset.id);
  else if (a === 'delcomp') { const id = t.dataset.id, n = (G.contests() || []).filter(e => e.compId === id).length;
    if (n) return G.toast(`It still has ${n} event${n > 1 ? 's' : ''}. Delete or move them first.`);
    if (!confirm(`Delete the competition "${compById(id)?.name}"? Its team loses access. This can\u2019t be undone.`)) return;
    await db.del('competitions/' + id); location.hash = '#/admin/comps'; G.toast('Competition deleted.'); }
  else if (a.startsWith('tm') || ['addorg', 'rmorg', 'coreq', 'plansave', 'tiersave', 'tieradd'].includes(a)) teamClick(t, a);
}
