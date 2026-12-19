import {regState, eventStart} from './lib/regwindow.js';
import {ask} from './lib/ask.js';
import {watchSponsors, onSponsors, sponsorStrip} from './sponsors.js';
import {RULESETS} from './lib/rulesets.js';
import {seasonStandings, DEFAULT_POINTS} from './lib/season.js';
// Competitions (series of events), moderators, organizer applications and the admin page.
// Roles: admin (everything, everywhere), moderator (their own competitions and those competitions' events),
// and everyone else (registrants, competitors, spectators).
let G = {}, COMPS = [], compsUnsub = null, APPS = [];
const listeners = new Set();
const $ = s => document.querySelector(s);

export function initOrgs(deps) { G = deps; }
export const comps = () => COMPS;
export const compById = id => COMPS.find(c => c.id === id) || null;
export function onComps(fn) { listeners.add(fn); return () => listeners.delete(fn); }
// Watched for everyone (competition names and themes are public) so event pages can tell moderators apart.
export function watchComps() {
  if (compsUnsub) return;
  compsUnsub = G.db().watch('competitions', cs => { COMPS = cs.sort((a, b) => String(a.name).localeCompare(String(b.name))); listeners.forEach(f => { try { f(COMPS); } catch (e) {} }); });
}
export function isModOf(compId) {
  const u = G.user(), c = compById(compId); if (!u || !c) return false;
  return u.verified !== false && (c.modEmails || []).includes(String(u.email || '').toLowerCase());
}
export const myComps = () => { const u = G.user(); return u?.admin ? COMPS : COMPS.filter(c => isModOf(c.id)); };
// Staff of an event = admin, or moderator of the event's competition.
export const isStaffOf = contest => !!G.user()?.admin || (!!contest?.compId && isModOf(contest.compId));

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
  <label class="f">Ruleset you use</label><select id="ap-rules">${['Mini Rock Rumble', ...RULESETS.map(r => r.name), 'Our own rules', 'Not sure yet'].map(n => `<option>${esc(n)}</option>`).join('')}</select>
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
  app.innerHTML = `<h1>Admin</h1><div class="tabs"><a class="tab on" href="#/admin">Applications</a><a class="tab" href="#/admin/comps">Competitions</a><a class="tab" href="#/bugs">Bugs</a></div><div id="adm">${G.sk(3)}</div>`;
  if (location.hash.startsWith('#/admin/comps')) { app.querySelectorAll('.tab').forEach((t, i) => t.classList.toggle('on', i === 1)); return compsAdmin(); }
  // If the live feed hasn't delivered in 6 s (Safari can leave it stalled), read the list straight from the server once.
  let got = false;
  const show = all => { APPS = all; const el = $('#adm'); if (!el) return;
    const rows = all.sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || b.ts - a.ts);
    el.innerHTML = rows.length ? rows.map(a => `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(a.compName)}</h3><span class="pill ${a.status === 'approved' ? '' : 'w'}">${esc(a.status)}</span></div>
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
function compsAdmin() {
  const draw = () => { const el = $('#adm'); if (!el) return;
    el.innerHTML = `<button class="btn pri" data-o="newcomp">+ New competition</button>` + (COMPS.length ? COMPS.map(c => `<a class="card ev" href="#/k/${c.id}"><div class="in"><h3>${esc(c.name)}</h3><div class="sub">${(c.modEmails || []).map(esc).join(', ') || 'No moderators yet'}</div></div></a>`).join('') : '<div class="empty">No competitions yet.</div>'); };
  draw(); const off = onComps(draw); G.addUnsub(off);
}
async function approve(id, all) {
  const a = all.find(x => x.id === id); if (!a || a.status !== 'pending') return;
  if (!confirm(`Approve ${a.compName}? ${a.name} (${a.email}) becomes its moderator.`)) return;
  const compId = slug(a.compName) + '-' + rand();
  await G.db().set('competitions/' + compId, {name: a.compName, about: a.about || '', where: a.where || '', website: a.website || '', rules: a.rules || '', theme: '', status: 'active',
    moderators: [a.uid], modEmails: [String(a.email).toLowerCase()], createdBy: G.user().uid, ts: Date.now(), fromApp: id}, false);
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
// ---- season standings ----
const SEASON = {}, SEASONTAB = {}; let lastSeason = null;
// Season awards (optional per competition): overall top 3 and each class leader. A moderator marks the season final.
function seasonChamps(c, s) {
  const nm = r => `${r.carNumber ? '#' + esc(r.carNumber) + ' ' : ''}${esc(r.name)}`, fin = !!c.seasonFinal, staff = isModOf(c.id) || !!G.user()?.admin;
  return `<div class="card sschamps"><h3 style="margin-top:0">Season champions ${fin ? '<span class="pill">final</span>' : '<span class="pill w">so far</span>'}</h3>
    <div class="row wrap">${s.overall.filter(r => r.rank <= 3).map(r => `<div class="sschamp r${r.rank}"><b>${['', '1st', '2nd', '3rd'][r.rank]} overall</b><div>${nm(r)}</div><div class="sub">${r.points} pts</div></div>`).join('')}</div>
    ${s.byClass.length ? `<div class="sub" style="margin-top:8px">${s.byClass.map(k => k.rows[0] ? `<b>${esc(k.name)}:</b> ${nm(k.rows[0])}` : '').filter(Boolean).join(' \u00b7 ')}</div>` : ''}
    ${staff ? `<p><button class="btn sm" data-o="seasonfinal" data-id="${esc(c.id)}" data-v="${fin ? '' : '1'}">${fin ? 'Reopen the season' : 'Mark the season final'}</button></p>` : ''}</div>`;
}
async function loadSeason(c, evs) {
  lastSeason = [c, evs];
  const box = document.getElementById('season'); if (!box) return;
  const key = c.id + ':' + evs.map(e => e.id).join(','), hit = SEASON[key];
  if (!hit || Date.now() - hit.at > 60e3) {
    if (!hit) box.innerHTML = '<p class="muted">Adding up the season\u2026</p>';
    const events = [];
    for (const e of evs.filter(x => x.published)) {
      try { const [runs, scores] = await Promise.all([G.db().list(`contests/${e.id}/runs`), G.db().list(`contests/${e.id}/scores`)]); events.push({id: e.id, name: e.name, date: eventStart(e) || '', classes: e.classes || [], runs, scores}); } catch (x) {}
    }
    events.sort((a, b) => a.date.localeCompare(b.date));
    SEASON[key] = {at: Date.now(), s: seasonStandings(events, {points: c.points?.length ? c.points : DEFAULT_POINTS, bestN: Number(c.bestN) || 0})};
  }
  const s = SEASON[key].s, el = document.getElementById('season'); if (!el) return;
  if (!s.overall.length) { el.innerHTML = '<p class="muted">No results yet this season.</p>'; return; }
  const champs = c.seasonAwards ? seasonChamps(c, s) : '';
  const evh = s.events.map(e => `<th title="${esc(e.name)}">${esc(e.date ? e.date.slice(5) : e.name.slice(0, 6))}</th>`).join('');
  const table = rows => `<div class="card scroll"><table class="ntab season"><tr><th>#</th><th>Driver</th>${evh}<th>Points</th></tr>${rows.map(r => `<tr class="${r.rank <= 3 ? 'top' : ''}"><td><b>${r.rank}</b></td><td>${r.carNumber ? '#' + esc(r.carNumber) + ' ' : ''}${esc(r.name)}</td>${s.events.map(e => { const x = r.perEvent[e.id]; return `<td>${x ? `${x.points}${x.place && x.place < 99 ? `<small> (${x.place})</small>` : ''}` : '\u2013'}</td>`; }).join('')}<td><b>${r.points}</b></td></tr>`).join('')}</table></div>`;
  const tab = SEASONTAB.v || 'overall';
  el.innerHTML = champs + `<div class="row wrap schedf"><button class="chip ${tab === 'overall' ? 'on' : ''}" data-o="season" data-v="overall">Overall</button>${s.byClass.map((k, i) => `<button class="chip ${tab === String(i) ? 'on' : ''}" data-o="season" data-v="${i}">${esc(k.name)}</button>`).join('')}</div>
    ${tab === 'overall' ? table(s.overall) : table(s.byClass[Number(tab)]?.rows || [])}
    <p class="sub">Points by place in each class: ${(c.points?.length ? c.points : DEFAULT_POINTS).join(', ')}${Number(c.bestN) ? ` \u00b7 each driver\u2019s best ${Number(c.bestN)} event${Number(c.bestN) > 1 ? 's' : ''} count` : ' \u00b7 every event counts'}. Ties go to more wins, then more 2nds, and so on. Overall adds up a driver\u2019s classes at each event.</p>`;
}
export function compPage(app, unsubs, compId) {
  const draw = () => {
    const c = compById(compId), u = G.user(), staff = !!u?.admin || isModOf(compId);
    if (!c) { app.innerHTML = COMPS.length ? '<h1>Competition not found</h1><a href="#/">Back to events</a>' : G.sk(3); return; }
    G.theme(c.theme || '');
    const evs = (G.contests() || []).filter(e => e.compId === compId && (e.published || staff)).sort((a, b) => (eventStart(b) || '').localeCompare(eventStart(a) || ''));
    app.innerHTML = `<div class="hero"><button class="btn sm sharebtn" data-a="share" data-k="k" data-id="${esc(c.id)}"><i aria-hidden="true">\u21AA</i> Share</button><div class="kicker">Competition</div><h1>${G.titleHtml({name: c.name, theme: c.theme})}</h1><div class="where">${esc(c.where || '')}</div></div>
    ${c.about ? `<p>${esc(c.about)}</p>` : ''}${c.website ? `<p><a href="${esc(/^https?:/.test(c.website) ? c.website : 'https://' + c.website)}" target="_blank" rel="noopener">${esc(c.website)}</a></p>` : ''}
    <h2>Events</h2>${staff ? '<button class="btn pri" data-o="newevent">+ New event</button>' : ''}
    ${evs.map(e => `<a class="card ev" href="#/c/${e.id}/info"><div class="band"></div><div class="in"><h3>${esc(e.name)} ${e.published ? '' : '<span class="pill w">draft</span>'}${regState(e).open ? '<span class="pill">registration open</span>' : ''}</h3><div class="sub">${esc(G.dateStr(e) || 'Dates coming soon')}</div></div></a>`).join('') || '<div class="empty">No events yet.</div>'}
    ${sponsorStrip(compId)}${staff ? `<p><a class="btn" href="#/k/${esc(compId)}/sponsors">Sponsors and Sponsor access</a></p>` : ''}
    <h2>Season standings</h2><div id="season"></div>
    ${staff ? compSettings(c) : ''}`;
    loadSeason(c, evs);
  };
  draw(); unsubs.push(onComps(draw)); unsubs.push(G.onContests(draw)); unsubs.push(watchSponsors(compId)); unsubs.push(onSponsors(id => { if (id === compId) draw(); }));
}
function compSettings(c) {
  const u = G.user();
  return `<div class="card"><h3>Sound pack</h3><p class="sub">The countdown, timer and call sounds for every event in this competition. Upload your own clips or design tones.</p><a class="btn" href="#/k/${c.id}/sounds">Edit sounds</a></div>
  <div class="card"><h3>Competition settings</h3><p class="sub">Only you and the other moderators see this.</p>
  <label class="f">Name</label><input type="text" id="cs-name" maxlength="80" value="${esc(c.name)}">
  <label class="f">Where</label><input type="text" id="cs-where" maxlength="120" value="${esc(c.where || '')}">
  <label class="f">Website</label><input type="text" id="cs-web" maxlength="200" value="${esc(c.website || '')}">
  <label class="f">About</label><textarea id="cs-about" rows="3">${esc(c.about || '')}</textarea>
  <label class="f">Theme for new events</label><select id="cs-theme">${Object.entries(G.themes()).map(([k, v]) => `<option value="${k}" ${(c.theme || '') === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
  <label class="f">Season points by place</label><input type="text" id="cs-points" value="${esc((c.points?.length ? c.points : DEFAULT_POINTS).join(', '))}"><p class="sub">1st, 2nd, 3rd... in each class at each event. Places past the end of the list get 0.</p>
  <label class="f">Events that count</label><select id="cs-best"><option value="0" ${!Number(c.bestN) ? 'selected' : ''}>Every event</option>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option value="${n}" ${Number(c.bestN) === n ? 'selected' : ''}>Each driver's best ${n}</option>`).join('')}</select>
  <label class="f" style="font-weight:400"><input type="checkbox" id="cs-awards" ${c.seasonAwards ? 'checked' : ''}> Season awards: show the season champions (overall top 3 and each class winner) on this page</label>
  <button class="btn pri" data-o="savecomp" data-id="${c.id}">Save</button>
  ${u?.admin ? `<p class="sub" style="margin-top:14px">Delete this competition: it must have no events left. Delete or move its events first.</p><button class="btn warn sm" data-o="delcomp" data-id="${c.id}">Delete competition\u2026</button>` : ''}
  <h3>Moderators</h3><p class="sub">Moderators can create and run this competition’s events. Add someone by the email they sign in with.</p>
  ${(c.modEmails || []).map(e => `<div class="row" style="justify-content:space-between"><span>${esc(e)}${e === String(u?.email || '').toLowerCase() ? ' <span class="sub">(you)</span>' : ''}</span>${(c.modEmails || []).length > 1 ? `<button class="rm" data-o="rmmod" data-id="${c.id}" data-e="${esc(e)}">remove</button>` : ''}</div>`).join('')}
  <div class="row"><input type="email" id="cs-mod" class="grow" placeholder="name@example.com"><button class="btn" data-o="addmod" data-id="${c.id}">Add</button></div></div>`;
}
async function saveComp(id) {
  const v = s => ($(s)?.value || '').trim(), name = v('#cs-name'); if (name.length < 2) return G.toast('Enter a name.');
  const points = v('#cs-points').split(/[,\s]+/).map(Number).filter(n => Number.isFinite(n) && n >= 0).slice(0, 50);
  await G.db().set('competitions/' + id, {name, where: v('#cs-where'), website: v('#cs-web'), about: v('#cs-about'), theme: $('#cs-theme').value, points: points.length ? points : DEFAULT_POINTS, bestN: Number($('#cs-best').value) || 0, seasonAwards: !!$('#cs-awards')?.checked}); Object.keys(SEASON).forEach(k => delete SEASON[k]); G.toast('Saved.');
}
// Moderators are matched by the verified email they sign in with.
async function modEdit(id, fn) {
  const c = compById(id); if (!c) return;
  const emails = fn([...(c.modEmails || [])]); if (!emails.length) return G.toast('A competition needs at least one moderator.');
  await G.db().set('competitions/' + id, {modEmails: emails});
}
// New event under a competition: copies classes, courses, scoring and rules from its latest event.
async function newEvent(compId) {
  const c = compById(compId), last = (G.contests() || []).filter(e => e.compId === compId).sort((a, b) => (eventStart(b) || '').localeCompare(eventStart(a) || ''))[0];
  const keep = ['tz', 'location', 'about', 'courses', 'classes', 'generalRules', 'timeLimitSec', 'timePenalty', 'pointOut', 'dnfScore', 'timeoutRule', 'scoreButtons', 'scoringSummary', 'ruleset', 'requireTech', 'deckSize', 'judgesPerRun', 'theme', 'accent', 'bannerUrl', 'playlistUrl', 'regForm'];
  const base = last ? Object.fromEntries(keep.filter(k => last[k] !== undefined).map(k => [k, last[k]])) : {};
  await G.newContest({...base, compId, theme: c?.theme ?? base.theme ?? '', name: (c?.name || 'New event') + ' – new event'});
}

export async function orgClick(e) {
  const t = e.target.closest('[data-o]'); if (!t) return;
  if (t.dataset.o === 'admreload') { e.preventDefault(); location.reload(); return; }
  if (t.dataset.o === 'seasonfinal') { await G.db().set('competitions/' + t.dataset.id, {seasonFinal: !!t.dataset.v}); if (lastSeason) { lastSeason[0] = {...lastSeason[0], seasonFinal: !!t.dataset.v}; loadSeason(...lastSeason); } return; }
  if (t.dataset.o === 'season') { SEASONTAB.v = t.dataset.v; if (lastSeason) loadSeason(...lastSeason); return; }
  const a = t.dataset.o, db = G.db();
  if (a === 'apply') sendApplication();
  else if (a === 'approve' || a === 'decline') (a === 'approve' ? approve : decline)(t.dataset.id, APPS);
  else if (a === 'newcomp') { const name = await ask({title: 'New competition', message: 'Competition name:', ok: 'Next'}); if (!name?.trim()) return; const email = await ask({title: 'New competition', message: 'Moderator\u2019s sign-in email (you can add more later):', value: G.user().email, ok: 'Create'}); if (!email?.trim()) return;
    const id = slug(name) + '-' + rand(); await db.set('competitions/' + id, {name: name.trim(), about: '', where: '', website: '', theme: '', status: 'active', moderators: [], modEmails: [email.trim().toLowerCase()], createdBy: G.user().uid, ts: Date.now()}, false); location.hash = '#/k/' + id; }
  else if (a === 'newevent') newEvent(location.hash.split('/')[2]);
  else if (a === 'savecomp') saveComp(t.dataset.id);
  else if (a === 'delcomp') { const id = t.dataset.id, n = (G.contests() || []).filter(e => e.compId === id).length;
    if (n) return G.toast(`It still has ${n} event${n > 1 ? 's' : ''}. Delete or move them first.`);
    if (!confirm(`Delete the competition "${compById(id)?.name}"? Its moderators lose access. This can\u2019t be undone.`)) return;
    await db.del('competitions/' + id); location.hash = '#/admin/comps'; G.toast('Competition deleted.'); }
  else if (a === 'addmod') { const em = ($('#cs-mod')?.value || '').trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return G.toast('Enter a valid email.'); await modEdit(t.dataset.id, l => l.includes(em) ? l : [...l, em]); G.toast(`${em} can now moderate this competition once they sign in.`); }
  else if (a === 'rmmod') { const em = t.dataset.e; if (!confirm(`Remove ${em} as a moderator?`)) return; await modEdit(t.dataset.id, l => l.filter(x => x !== em)); }
}
