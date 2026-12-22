import {init, DEMO} from './lib/store.js';
import {initBugs, bugsPage, watchBugCount, blog, feedSeen} from './bugs.js';
import {classRows, eventClassFrom, eventOnly, compClassOf} from './lib/classes.js';
import {normNumber, numberError, numberDocId, wanted, clashes} from './lib/numbers.js';
import {initOrgs, watchComps, watchTeam, onComps, compById, myComps, myModComps, isStaffOf, onTeamOf, canDo, roleOf, isOrgOf, applyPage, adminPage, compPage, orgClick, comps, contestSeasonId, seasonById, titlesOf, seasonsOf, seasonGroups, seasonPicker, seasonHead, seasonBody, SEASONVIEW, contestSeriesId, seriesById, allSeasons, today as todayDate} from './orgs.js';
import {seasonStatus} from './lib/seasons.js';
import {seasonsOn as seasonsOnDate, rangeText} from './lib/seasons.js';
import {usageLevel, eventUsage, limitsOf} from './lib/plans.js';
import {deriveQueue, applyFree} from './lib/queue.js';
import {calcTotal, rankClass, fmtTime, tvClock, runElapsed, endPause, runMarks} from './lib/scoring.js';
import {watchStandards, watchOwn, findRuleset, rulesetOptions, newerRuleset, newerRulesetHTML, saveScoringAs, askRulesetName} from './rulesets.js';
import {rulesetPatch, stampOf} from './lib/rulesetops.js';
import {pushPatch} from './lib/pushdown.js';
import {formOf, fieldsHTML, readAnswer, missingAnswers, cleanAnswers, answersText, builderHTML, BUILT_IN_FORMS, newFieldId} from './forms.js';
import {cardSig, compareCards, canFinalize} from './lib/twojudge.js';
import {BUILD} from './build.js';
import {paint, afterPaint} from './lib/paint.js';
import {planSchedule, cycleTimes, orderChanged, sameFamily, openSeats} from './lib/schedule.js';
import {ROSTER, judgeStatus, nextRun, sortRoster} from './lib/roster.js';
import {eventStats} from './lib/stats.js';
import {makeIdentity, chosenName} from './lib/identity.js';
import {classUsage, splitRequest, placeInLine} from './lib/waitlist.js';
import {qrSVG} from './lib/qr.js';
import {initMyStats, statsPage} from './mystats.js';
import {initDriverCard, publicCard} from './drivercard.js';
import {initRivals} from './rivals.js';
import {resultChanges, stable} from './lib/driverstats.js';
import {initProfile, profilePage, profileClick, loadProfile, loadCars, saveProfile, shrinkPhoto, carNum, buildSaved} from './profile.js';
import {SLOTS, slotOf, mapsToNotes, parseWav, fromB64} from './lib/sounds.js';
import {ask} from './lib/ask.js';
import {totals, slotWho, kidName, slotLabel, nick, carKey, slotCar, regChange, upAlert, soonAlert} from './lib/youth.js';
import {calEvents, icsText, googleLinks} from './lib/ics.js';
import {TZS, DEFAULT_TZ, tzOf, eventDays, eventStart, regState, regFields, regLine, fmtWhen, fmtDays, closeShown, liveWins} from './lib/regwindow.js';
import {initSponsors, sponsorsPage, sponsorWork, watchSponsors, onSponsors, sponsorStrip, watchMine, onMine, mySponsorLinks} from './sponsors.js';
import {initPrizes, prizesTab, prizeInfoHTML, prizeLine, applyPlan, setBisWinners, addPrize} from './prizes.js';
import {initSS, ssRegInit, ssRegHTML, ssCheck, ssSnapshot, ssSaveFromForm, ssCheckinBit, shineTab, voteTvHTML, votePage, bisWinnersHTML} from './showshine.js';
import {initRaffle, perksDriverHTML} from './raffle.js';
import {initFit, truckOptions, truckNote, onlyTruck, fitLine} from './classfit.js';
import {initMove, moveBit} from './movedesk.js';
import {initPay, payCheckinHTML, byMethod, PAY, methodsOf} from './payments.js';
import {initSounds, soundsPage, watchSets, onSets, visibleSets, setById} from './sounds.js';
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid8 = () => Math.random().toString(36).slice(2, 8);
const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';
let db, user = null, unsubs = [], ST = {}, tmr = null, wt = null, tvt = null, tvi = 0, J = {}, actx = null; // ST = live data for the current contest

// Leaving a contest also hides its judge banners: a left-over "Take the lead seat" button would write to no contest.
function clearSubs() { stopPack(); unsubs.forEach(u => u()); unsubs = []; ST = {}; for (const id of ['#brk', '#swp']) { const el = $(id); if (el) { el.hidden = true; el.innerHTML = ''; } } clearInterval(tmr); clearTimeout(wt); clearInterval(tvt); tvt = null; }
function disp(name) { const p = String(name).trim().split(/\s+/); return p.length > 1 ? p[0] + ' ' + p[p.length - 1][0] + '.' : p[0]; }

async function main() {
  db = await init();
  // Every live feed notes when it last delivered data, so a bug report can show a stalled feed.
  { const w = db.watch.bind(db); db.watch = (p, cb) => w(p, v => { feedSeen(p); cb(v); }); }
  initBugs({db: () => db, user: () => user, esc, toast, state: diagState});
  initDriverCard({db: () => db, user: () => user, esc, toast, ask, sk: skLines, seasons: () => allSeasons().filter(s => s.published), contestsReady: () => !!CONTESTS, onContests});
  initRivals({db: () => db, user: () => user, esc, toast, contestsReady: () => !!CONTESTS, onContests});
  initMyStats({db: () => db, user: () => user, esc, toast, seasons: () => allSeasons().filter(s => s.published), seasonsNow: () => allSeasons().filter(s => s.published && !s.final && seasonStatus(s, todayDate()) !== 'past').sort((a, b) => String(a.start).localeCompare(String(b.start))), contests: () => CONTESTS || [], contestsReady: () => !!CONTESTS, onContests, onComps, seasonKey: c => contestSeasonId(c), seasonName: id => seasonById(id)?.name || '', titles: titlesOf, onTeam: onTeamOf, today: todayDate, seasonOver: id => { const s = seasonById(id); return !!s && (!!s.final || seasonStatus(s, todayDate()) === 'past'); }});
  initProfile({db: () => db, user: () => user, hello: (f, l) => setHelloName(f, l), esc, toast, contests: () => CONTESTS || [], rankClass, fmtTime, state: ST, isOrg: () => !!user?.admin || myComps().length > 0});
  document.addEventListener('click', e => { const t = e.target.closest?.('[data-a],[data-bug],button,a.tab'); if (t) blog('tap ' + (t.dataset.a || t.dataset.bug || '') + ' "' + (t.textContent || '').trim().slice(0, 30) + '"'); }, true);
  initOrgs({db: () => db, user: () => user, esc, toast, idToken: () => db.idToken(), sk: n => skLines(n), setApps: n => { const b = $('#appn'); if (b) { b.textContent = n || ''; b.hidden = !n; } },
    addUnsub: f => unsubs.push(f), theme: t => applyTheme(t), titleHtml: c => titleHtml(c), themes: () => THEMES, dateStr: c => dateStr(c).replace(/&amp;/g, '&'), contests: () => CONTESTS, onContests,
    newContest: base => newContest(base)});
  document.addEventListener('click', orgClick);
  initSounds({db: () => db, user: () => user, esc, toast, sk: n => skLines(n), theme: t => applyTheme(t), preview: previewSlot, stop: stopPreview, unlock: unlockAudio,
    isMod: id => isOrgOf(id), isStaffOf: c => isStaffOf(c), compName: id => compById(id)?.name || '', contests: () => CONTESTS || []});
  initPrizes({db: () => db, full: () => STAFF(), can: p => CAN(p), esc, toast, ST: () => ST, dn, user: () => user, $tb: () => $('#tabbody'), audit: (...x) => audit(...x), redraw: () => draw(ST.tab), addUnsub: f => unsubs.push(f), demo: () => DEMO, idToken: () => db.idToken(), comp: id => compById(id), contests: () => CONTESTS || []});
  initSS({db: () => db, esc, toast, ST: () => ST, $tb: () => $('#tabbody'), user: () => user, full: () => STAFF(), contests: () => CONTESTS || [], refresh: () => ssRefresh(), qrSVG, shrink: f => shrinkPhoto(f), setBisWinners,
    seasonKey: x => contestSeasonId(x), seasonName: x => seasonById(contestSeasonId(x))?.name || '',
    onVoteOpen: () => sendPush([...new Set((ST.entries || []).filter(e => !e.withdrawn).map(e => e.id))].map(uid => ({uid, title: 'Best in Show voting is open', body: `Vote for your favorite truck in each scale at ${ST.c?.name || 'the event'}.`, tag: 'vote-' + ST.cid, tab: 'vote'})))});
  initPay({db: () => db, log: (a, w) => logAct(a, w), esc, toast, ST: () => ST, user: () => user, slotsFor: e => slotsFor(e), patchRun: (e, s, p) => patchRun(e, s, p), shrink: (f, m, t) => shrinkPhoto(f, m, t),
    setPayTo: () => { if (!D) return; D.payTo = {uid: user.uid, name: user.name || user.email}; ST.drawn = null; setup(); }});
  initFit({db: () => db, user: () => user, esc, toast, state: () => ST, compClass: k => ST.c && ccFor(k), redrawReg: () => regRedraw('cls'), garage: buildSaved});
  initMove({db: () => db, esc, toast, ST: () => ST, can: p => CAN(p), log: (a, w) => logAct(a, w), slotsFor: e => slotsFor(e), baseRun: (e, s) => baseRun(e, s), compClass: k => ccFor(k)});
  initRaffle({db: () => db, esc, toast, ST: () => ST, redraw: () => draw(ST.tab), addUnsub: f => unsubs.push(f), addPrize});
  initSponsors({db: () => db, demo: () => DEMO, idToken: () => db.idToken(), esc, toast, dn, user: () => user, sk: n => skLines(n), comp: id => compById(id), isStaffComp: id => !!user?.admin || isOrgOf(id), onComps, contests: () => CONTESTS || [], onContests});
  onMine(() => who());
  onSets(() => { const el = $('#ssel'); if (el && D) el.innerHTML = soundSetOptions(); });
  watchComps(); watchContests(); onContests(() => { if (ST.c && ['shine', 'vote'].includes(ST.tab)) ssRefresh(); }); onComps(() => { if (ST.c) { staffSubs(); draw(ST.tab); } who(); });
  if (DEMO) { $('#demo').hidden = false; seedDemo(); }
  let bugSub = null;
  netBanner();
  db.onAuth(u => { user = u; watchTeam(); watchMine(u); ST.profile = undefined; ST.cars = undefined; if (u) syncClock(); bugSub?.(); bugSub = null; clearSubs(); who(); if (u?.admin) bugSub = watchBugCount(n => { const b = $('#bugn'); if (b) { b.textContent = n || ''; b.hidden = !n; } }); route(); });
  addEventListener('hashchange', route);
}
// "Hi, Alton" in the top bar, so it's plain you're signed in. First name from My garage, else the Google name, else the email.
// HELLO also keeps the last name: judges show under the name they chose here, not their Google account's name.
let HELLO = {uid: '', first: '', last: ''};
function setHelloName(first, last) { if (user) { HELLO = {uid: user.uid, first: String(first || '').trim(), last: String(last ?? HELLO.last ?? '').trim()}; who(); } }
function helloName() {
  if (!user) return '';
  if (HELLO.uid !== user.uid) { HELLO = {uid: user.uid, first: '', last: ''}; loadProfile(user.uid).then(p => { if (HELLO.uid === user?.uid && (p?.first || p?.last)) { HELLO.first = p.first || ''; HELLO.last = p.last || ''; who(); } }); }
  return HELLO.first || String(user.name || '').split(' ')[0] || String(user.email || '').split('@')[0];
}
function who() {
  // "Hi, Alton" and the email sit beside the logo, apart from the buttons.
  { const h = $('#hello'); if (h) { h.hidden = !user; h.innerHTML = user ? `<b>Hi, ${esc(helloName())}</b><span>${esc(user.email)}${user.admin ? ' \u00b7 admin' : myComps().length ? ' \u00b7 organizer' : myModComps().length ? ' \u00b7 moderator' : ''}</span>` : ''; if (user) h.title = 'Signed in as ' + user.email + ': My garage'; } }
  const snd = '<a class="btn sm home" href="#/">\u2302 Home</a> <button class="btn sm" data-a="sndpanel">♪ Sound</button> ';
  const spb = user && mySponsorLinks().length ? '<a class="btn sm" href="#/sponsor">Sponsor</a> ' : '';
  $('#who').innerHTML = snd + spb + (user ? `${user.admin ? '<a class="btn sm" href="#/admin">Admin <b id="appn" class="bugn" hidden></b></a> <a class="btn sm" href="#/bugs">Bugs <b id="bugn" class="bugn" hidden></b></a> ' : ''}<a class="btn sm" href="#/me">My garage</a> <button class="btn sm" data-a="out">Sign out</button>` : `<a class="btn sm" href="#/signin">Sign in</a>`);
}
let lastHash = '';
const THEMES = {'': 'Switchback (default)', rumble: 'Mini Rock Rumble'};
function applyTheme(t, cid) {
  t = THEMES[t] && t ? t : '';
  if (cid) try { localStorage.setItem('sb_theme_' + cid, t); } catch (e) {}   // remembered so the next visit paints in the right theme at once
  if ((document.documentElement.dataset.theme || '') === t) return;
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  const ic = document.querySelector('link[rel="icon"]'), ap = document.querySelector('link[rel="apple-touch-icon"]');
  if (ic) { ic.href = t === 'rumble' ? 'mrr/favicon.png' : 'favicon.svg'; ic.type = t === 'rumble' ? 'image/png' : 'image/svg+xml'; }
  if (ap) ap.href = t === 'rumble' ? 'mrr/icon-192.png' : 'icon-192.png';
}
const cachedTheme = cid => { try { return localStorage.getItem('sb_theme_' + cid) || ''; } catch (e) { return ''; } };
// In the Mini Rock Rumble theme, the words "Mini Rock Rumble" are shown as the lettering from the logo.
const WM = '<img class="wm" src="mrr/wordmark.png" alt="Mini Rock Rumble">';
const titleHtml = (c) => c.theme === 'rumble' ? esc(c.name).replace(/mini\s+rock\s+rumble/i, WM) : esc(c.name);
let ST_last = null;
function route() {
  if (!location.hash.startsWith('#/signin')) lastHash = location.hash;
  const p = location.hash.replace(/^#\/?/, '').split('/');
  // Switching tabs inside the same contest keeps the live data connections open and redraws at once from what
  // is already loaded. Tearing them down and waiting for fresh data on every tab tap is what left the page
  // stuck on the old tab now and then (most often in Safari).
  if (p[0] === 'c' && p[1] && ST.cid === p[1] && ST.c) {
    clearInterval(tmr); clearTimeout(wt); clearInterval(tvt); tvt = null;
    document.body.classList.remove('tv'); ST.editing = false; ST.drawn = null; ST.tab = p[2] || 'info'; ST.station = p[3] === 'station';
    return draw(ST.tab);
  }
  clearSubs(); document.body.classList.remove('tv');
  if (p[0] === 'c' && p[1]) { if (ST_last !== p[1]) { applyTheme(cachedTheme(p[1])); document.documentElement.style.removeProperty('--acc'); } ST_last = p[1]; { const r = contestPage(p[1], p[2] || 'info'); ST.station = p[3] === 'station'; return r; } }
  ST_last = null; applyTheme(''); { const bk = $('#brk'); if (bk) bk.hidden = true; } document.documentElement.style.removeProperty('--acc');
  if (p[0] === 'signin') return signInPage();
  if (p[0] === 'bugs') return bugsPage(app, unsubs);
  if (p[0] === 'me' && ['stats', 'badges', 'goals', 'trucks', 'truck', 'run', 'card', 'rivals'].includes(p[1])) return statsPage(app, p, unsubs);
  if (p[0] === 'me') return profilePage(app);
  if (p[0] === 'd') return publicCard(app, p[1], unsubs);
  if (p[0] === 'apply') return applyPage(app, unsubs);
  if (p[0] === 'admin') return adminPage(app, unsubs);
  if (p[0] === 'k' && p[1] && p[2] === 'sponsors') return sponsorsPage(app, unsubs, p[1]);
  if (p[0] === 'sponsor') return sponsorWork(app, unsubs);
  if (p[0] === 'k' && p[1] && p[2] === 'sounds') return soundsPage(app, unsubs, p[1]);
  if (p[0] === 'k' && p[1]) return compPage(app, unsubs, p[1]);
  listPage();
}

// ---------- contest list ----------
// All events are watched once, for the home page and competition pages.
let CONTESTS = null; const contestListeners = new Set();
function watchContests() { db.watch('contests', cs => { CONTESTS = cs; contestListeners.forEach(f => { try { f(cs); } catch (e) {} }); }); }
function onContests(f) { contestListeners.add(f); return () => contestListeners.delete(f); }
function listPage() {
  const draw = () => {
    if (!CONTESTS) { app.innerHTML = '<h1>Events</h1>' + skLines(3); return; }
    const mine = myComps(), byDate = (a, b) => (eventStart(a) || '').localeCompare(eventStart(b) || '');
    const vis = CONTESTS.filter(c => c.published || onTeamOf(c)).sort(byDate), helps = myModComps().filter(k => !mine.includes(k));
    const card = c => `<a class="card ev" href="#/c/${c.id}/info"><div class="band"></div><div class="in"><h3>${esc(c.name)} ${c.published ? '' : '<span class="pill w">draft</span>'}${regPill(c)}</h3><div class="sub">${dateStr(c) || 'Dates coming soon'}${c.location ? ' \u00b7 ' + esc(c.location) : ''}</div></div></a>`;
    const groups = comps().map(k => ({k, evs: vis.filter(c => c.compId === k.id)})).filter(g => g.evs.length || mine.includes(g.k));
    const loose = vis.filter(c => !c.compId || !compById(c.compId));
    // Each competition: its Season dropdown (Current, Future, Past; opens on Current), then that season's events.
    const compHTML = g => { const staff = !!user?.admin || isOrgOf(g.k.id), when = SEASONVIEW['h:' + g.k.id] || 'current';
      const evs = g.evs.filter(c => { const se = seasonById(contestSeasonId(c)); return staff || onTeamOf(c) || !se || se.published; });
      const sg = seasonGroups(g.k.id, evs, when, staff), several = sg.length > 1 || sg.some(x => x.season);
      return `${seasonsOf(g.k.id).length ? seasonPicker('h:' + g.k.id, when) : ''}${sg.map(x => (several ? seasonHead(x.season) : '') + seasonBody('h:' + g.k.id, x, card)).join('') || `<p class="muted">${seasonsOf(g.k.id).length ? `No ${when} events.` : 'No events yet.'}</p>`}`; };
    app.innerHTML = `<h1>Events</h1>${mine.length && !user?.admin ? `<p class="sub">You organize ${mine.map(k => `<a href="#/k/${k.id}">${esc(k.name)}</a>`).join(', ')}.</p>` : ''}${helps.length && !user?.admin ? `<p class="sub">You help run ${helps.map(k => esc(k.name)).join(', ')} as a moderator. Open an event and use its Manage tab.</p>` : ''}
      ${groups.map(g => `<div class="compgrp"><div class="row" style="justify-content:space-between;align-items:baseline"><h2><a href="#/k/${g.k.id}">${esc(g.k.name)}</a></h2>${mine.includes(g.k) ? `<a class="btn sm" href="#/k/${g.k.id}">Manage</a>` : ''}</div>${compHTML(g)}</div>`).join('')}
      ${loose.length ? `${groups.length ? '<h2>Other events</h2>' : ''}${loose.map(card).join('')}` : ''}
      ${!vis.length && !groups.length ? '<div class="empty">No events yet.</div>' : ''}
      ${user?.admin ? '<button class="btn pri" data-a="newc">+ New contest</button> ' : ''}
      <div class="card applycta"><b>Run RC crawling events?</b> Set up your own competition on Switchback: registration, check-in, judging and live results. <a href="#/apply">Apply to run a competition</a></div>`;
  };
  draw(); unsubs.push(onContests(draw)); unsubs.push(onComps(draw));
}
async function newContest(base = {}) {
  const id = slug('contest') + '-' + uid8();
  await db.set('contests/' + id, {name: 'New contest', location: '', about: '', published: false, regOpen: false,
    dates: [{date: '', label: 'Contest day'}], courses: [{id: 'c1', name: 'Course 1'}, {id: 'c2', name: 'Course 2'}],
    classes: [], generalRules: '', playlistUrl: '', timeLimitSec: 180, timePenalty: 10, penaltyNote: '', requireTech: false, deckSize: 2, judgesPerRun: 2,
    scoreButtons: [{id: 'b1', label: 'Gate touch', pts: 1}, {id: 'b2', label: 'Missed gate', pts: 5}, {id: 'b3', label: 'Rescue / hand touch', pts: 3}], createdBy: user.uid, ...base, published: false, regOpen: false, dates: [], start: '', end: '', tz: base.tz || browserTz(), regMode: 'auto', regOpenAt: {date: '', time: ''}, regCloseAt: {date: '', time: ''}, regFrom: 0, regUntil: 0, regAnnounced: 0}, false);
  // A competition's default prize plan starts the new event's prize table.
  const plan = base.compId && compById(base.compId)?.defaultPrizePlan;
  if (plan) { try { const r = await applyPlan(db, plan, id, {classes: base.classes || []}); if (r.added) toast(`Started with ${r.added} prize${r.added === 1 ? '' : 's'} from the competition's prize plan.`); } catch (e) {} }
  location.hash = `#/c/${id}/setup`;
}

// ---------- sign in ----------
function signInPage(msg = '', o = {}) {
  const from = o.how === 'ours' ? 'our minirockrumble.com address' : 'noreply@\u2026firebaseapp.com';
  app.innerHTML = `<h1>Sign in</h1><div class="card"><p>Sign in so we can verify your email and keep one registration per person.</p>
  <button class="btn pri big" data-a="google">Continue with Google</button>
  <h2>Or get an email link</h2><div class="row"><input type="email" id="em" class="grow" placeholder="you@example.com" value="${esc(o.sent || '')}"><button class="btn" data-a="elink" ${o.sent ? 'disabled' : ''}>${o.sent ? 'Sent' : 'Send link'}</button></div>
  ${o.sent ? `<div class="note good"><b>Link sent to ${esc(o.sent)}.</b> It usually arrives within a minute, but can take up to five.
    <ul style="margin:6px 0 0 18px;padding:0"><li>Not there? Check <b>Spam</b> or <b>Junk</b> (and Promotions in Gmail). It comes from <b>${esc(from)}</b>.</li>
    <li>Open the link in this same browser. If it asks, type your email again.</li><li>In a hurry? <b>Continue with Google</b> signs you in right away.</li></ul>
    <p class="sub" id="resend" style="margin-bottom:0">You can send another link in <span id="rsn">60</span> s.</p></div>` : ''}
  ${o.sent && o.how === 'ours' ? `<div class="card codebox"><b>Using the app from your home screen?</b><p class="sub">Tapping the link opens Safari, not the app. Type the 6-digit code from the email here instead.</p>
    <div class="row"><input id="scode" class="grow" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123 456" aria-label="6-digit code"><button class="btn pri" data-a="scode">Sign in</button></div><div id="scerr" class="sub bad"></div></div>` : ''}
  <div id="sm" class="note" ${msg ? '' : 'hidden'}>${esc(msg)}</div></div>`;
  if (o.sent) { let n = 60; const tick = setInterval(() => { n--; const el = $('#rsn'), b = document.querySelector('[data-a=elink]');
    if (!el || !b) return clearInterval(tick);
    if (n > 0) { el.textContent = n; return; }
    clearInterval(tick); b.disabled = false; b.textContent = 'Send again'; $('#resend').textContent = 'Still nothing? Send another link, or check the address is right.'; }, 1000); }
}

// ---------- contest page ----------
// STAFF = admin or organizer of this event's competition (everything, including setup).
// TEAM = anyone on its team, moderators included; CAN(job) = a moderator job (always true for STAFF). See lib/roles.js.
const STAFF = () => isStaffOf(ST.c);
const TEAM = () => onTeamOf(ST.c);
const CAN = p => canDo(ST.c, p);
// Which Manage tabs each person sees: organizers all of them, moderators only those their jobs use.
const CHECKIN_JOBS = ['present', 'tech', 'pay', 'undopay', 'free', 'walkin'];
const TAB_JOBS = {dash: null, setup: ['setup'], checkin: CHECKIN_JOBS, run: ['judges', 'order', 'calls'], scores: ['editscore', 'disputes'], prizes: ['prizes', 'vote'], shine: ['vote']};
const tabOk = t => !(t in TAB_JOBS) || STAFF() || (!!TAB_JOBS[t] && CAN(TAB_JOBS[t]));
// Organizer-only data starts once we know this person runs the event (admin or organizer); moderators get what their jobs need.
// Driver stats read one saved results document per class (lib/driverstats.js). An organizer's open screen keeps them right:
// written when a class is marked final, rewritten when a score, name or truck changes later, removed when it's reopened.
let settleT = null;
function settleSoon() {
  if (!ST.results || settleT) return;   // only screens that may write them watch them
  settleT = setTimeout(async () => { settleT = null; const cid = ST.cid;
    if (!ST.c || !ST.results || !ST.loaded.runs || !ST.loaded.scores || navigator.onLine === false) return;
    for (const x of resultChanges({contest: ST.c, runs: ST.runs, scores: ST.scores, saved: ST.results})) {
      const k = x.classId, was = (ST.settled = ST.settled || {})[k], v = x.doc ? stable(x.doc) : '', n = was?.v === v ? was.n + 1 : 1; if (n > 3) continue;   // refused by the server: don't try forever
      ST.settled[k] = {v, n}; await (x.doc ? db.setQuiet(`contests/${cid}/results/${x.classId}`, x.doc, false) : db.del(`contests/${cid}/results/${x.classId}`)).catch(() => {});
    }
  }, 2000);
}
function staffSubs() {
  const cid = ST.cid; if (!cid || ST.staffOn || !TEAM()) return; ST.staffOn = true;
  const full = STAFF();
  if (full || CAN(['judges', 'editscore'])) judgeWatch(cid);
  if (full) {
    const fresh = () => { const sel = $('#rssel'); if (sel) { const v = sel.value; sel.innerHTML = rulesetOptions(ST.c?.compId || ''); sel.value = v; } const n = $('#rsnew'); if (n && D) n.innerHTML = newerRulesetHTML(D, rulesLocked()); };
    unsubs.push(watchStandards(fresh), watchOwn(ST.c?.compId || '', fresh));
  }
  unsubs.push(db.watch(`contests/${cid}/judges`, j => { ST.unlocked = j; if (ST.tab === 'run') draw(ST.tab); }));
  unsubs.push(db.watch(`contests/${cid}/checks`, x => { ST.checks = x; if (['run', 'dash'].includes(ST.tab) && !ST.dragging) draw(ST.tab); }));
  if (full || CAN('prizes') || CAN('editscore')) unsubs.push(() => { clearTimeout(settleT); settleT = null; }, db.watch(`contests/${cid}/results`, x => { ST.results = x; settleSoon(); }));
  if (full || CAN('editscore')) unsubs.push(db.watch(`contests/${cid}/audit`, x => { ST.audit = x.sort((p, q) => q.at - p.at); if (ST.tab === 'scores' && !ST.editingLock) draw(ST.tab); }));
  if (full && ST.c?.compId) { unsubs.push(db.watch('plans/' + ST.c.compId, p => { ST.plan = p; })); unsubs.push(db.watch('config/tiers', d => { ST.tiers = d?.list || null; })); }
  if (full) unsubs.push(db.watch(`contests/${cid}/activity`, x => { ST.activity = x.sort((p, q) => q.at - p.at).slice(0, 200); if (ST.tab === 'dash') draw(ST.tab); }));
  unsubs.push(() => { ST.spUn?.(); ST.spUn = null; ST.spComp = undefined; }, onSponsors(() => { if (['info', 'results', 'prizes'].includes(ST.tab)) { ST.drawn = null; draw(ST.tab); } }));
  unsubs.push(db.watch(`contests/${cid}/prizes`, x => { ST.prizes = x; if (['prizes', 'info', 'results'].includes(ST.tab)) { if (ST.tab === 'prizes') ST.drawn = null; draw(ST.tab); } }));
  if (full || CAN('vote')) unsubs.push(db.watch(`contests/${cid}/ballots`, x => { ST.ballots = x; ssRefresh(); }));
  if (full || CAN('disputes')) unsubs.push(db.watch(`contests/${cid}/disputes`, x => { ST.disputes = x.sort((p, q) => q.at - p.at); if (ST.tab === 'scores') draw(ST.tab); }));
  if (full) unsubs.push(db.watch('forms', f => { ST.forms = f.sort((a, b) => a.name.localeCompare(b.name)); }));
  unsubs.push(db.watch(`contests/${cid}/entries`, e => { if (ST.prevEntryN !== undefined && e.length > ST.prevEntryN) popNew(); ST.prevEntryN = e.length; if (ST.loaded.entries) regChangeAlert(ST.entries || [], e); ST.entries = e; ST.loaded.entries = true; publishClassUse(); draw(ST.tab); }));
}
// Two-judge data (seats and each judge's scorecard) is only readable by judges and admins, so it is watched once the person is one.
function judgeWatch(cid) {
  if (ST.jw) return; ST.jw = true;
  unsubs.push(db.watch(`contests/${cid}/seats`, s => { ST.seats = s; breakBanner(); swapBanner(); draw(ST.tab); }));
  unsubs.push(db.watch(`contests/${cid}/breaks`, b => { ST.breaks = b; breakAlerts(b); breakBanner(); applyCovers(); draw(ST.tab); }));
  unsubs.push(db.watch(`contests/${cid}/cards`, c => { const old = new Map((ST.cards || []).map(k => [k.id, k])); ST.cards = c.map(k => { const o = old.get(k.id); return o && (o.ts || 0) > (k.ts || 0) && o.uid !== user?.uid ? o : k; });   // never step back to an older copy than a server fetch gave us
 if (ST.c && J.runId) { if (ST.tab === 'judge' && !J.finishing) paintPartner(); } draw(ST.tab); }));
}
function contestPage(cid, tab) {
  clearSubs(); ST = {cid, tab, runs: [], entries: [], scores: [], live: null, c: null, loaded: {}};
  unsubs.push(db.watch('contests/' + cid, c => { ST.c = c; if (!c) { app.innerHTML = '<p class="muted">Contest not found.</p>'; return; } settleSoon(); liveSync(cid, c); followPack(c.compId || '', c.soundSet || ''); if ((c.compId || '') !== ST.spComp) { ST.spUn?.(); ST.spComp = c.compId || ''; ST.spUn = watchSponsors(ST.spComp); } staffSubs(); if (ST.staffOn && ST.mineSub) { ST.mineSub(); ST.mineSub = null; } draw(ST.tab); }));
  unsubs.push(db.watch(`contests/${cid}/ssEntries`, x => { ST.ssEntries = x; ssRefresh(); }));
  unsubs.push(db.watch(`contests/${cid}/runs`, r => { if (ST.prevRuns) runSounds(ST.prevRuns, r, ST.tab); ST.prevRuns = Object.fromEntries(r.map(x => [x.id, x])); ST.runs = r; ST.loaded.runs = true; settleSoon(); resultSounds(ST.tab); myAlerts(); if (ST.breaks) applyCovers(); draw(ST.tab); }));
  unsubs.push(db.watch(`contests/${cid}/live/state`, l => { ST.live = l; draw(ST.tab); }));
  unsubs.push(db.watch(`contests/${cid}/live/classes`, u => { ST.classUse = u?.use || null; if (ST.tab === 'register') document.querySelectorAll('.spots[data-k]').forEach(el => { const k = (ST.c.classes || []).find(x => x.id === el.dataset.k); if (k) el.innerHTML = spotsPill(k); }); }));
  unsubs.push(db.watch(`contests/${cid}/live/schedule`, s => { const prev = ST.sched; ST.sched = s; schedArrived(prev, s); }));
  unsubs.push(db.watch(`contests/${cid}/scores`, r => { ST.scores = r; ST.loaded.scores = true; settleSoon(); resultSounds(ST.tab); draw(ST.tab); }));
  if (user) unsubs.push(db.watch(`contests/${cid}/judges/${user.uid}`, j => { if (ST.judgeDoc && !j && !STAFF()) { J = {}; toast('An organizer removed you from judging. Enter the judge PIN to judge again.', null, 12000); } ST.judgeDoc = j; if (j) judgeWatch(cid); swapBanner(); draw(ST.tab); }));
  if (user) unsubs.push(db.watch(`contests/${cid}/entries/${user.uid}`, e => { ST.mine = e; draw(ST.tab); }));
}
let drawLock = false;
function draw(tab) {
  const c = ST.c; if (!c) { if (!app.querySelector('.sk-hero')) app.innerHTML = skPage(); return; }
  if (['dash', 'checkin', 'run', 'scores', 'setup', 'prizes'].includes(tab) && !tabOk(tab)) tab = TEAM() ? (Object.keys(TAB_JOBS).find(tabOk) || 'info') : 'info';
  if (tab === 'judge' && !user) tab = 'info';
  if (tab === 'scores' && ST.editing && ST.drawn === 'scores') return;
  if (tab === 'judge' && J.counting) return;
  if (ST.c && TEAM()) publishSoon();
  setTimeout(installNudge, 1500);
  if ((tab === 'run' || tab === 'schedule') && ST.dragging) return;   // a judge chip being dragged (a focused judge picker is left alone by paint)
  if (tab === 'judge' && J.signing && ST.drawn === 'judge') return;   // never wipe a signature in progress
  if (tab === 'judge' && ST.drawn === 'judge' && J.runId && !J.finishing) { const r = curRun(); if (r && r.state === 'running') return; }
  // Do not redraw a form the person is typing in.
  if (tab === 'register' && ST.mine && !ST.mineApplied) { ST.mineApplied = true; reg.init = false; ST.drawn = null; }
  if (['setup', 'register'].includes(tab) && ST.drawn === tab) return;
  $('#tabbody')?.classList.remove('judgev'); wake(tab === 'judge' || tab === 'tv'); document.body.dataset.tab = tab;
  const tabs = [['info', 'Info'], ['register', 'Register'], ['live', 'Live'], ['schedule', 'Schedule'], ['results', 'Results'], ['media', 'Videos'], ['tv', 'TV']];
  if (user) tabs.push(['judge', 'Judge']);
  const ADM = [['dash', 'Dashboard'], ['checkin', 'Check-in'], ['run', 'Run control'], ['scores', 'Scores'], ['prizes', 'Prizes'], ['shine', 'Show & Shine'], ['setup', 'Setup']].filter(x => tabOk(x[0])), inAdm = ADM.some(x => x[0] === tab);
  if (inAdm) ST.lastAdm = tab;
  if (TEAM() && ADM.length) tabs.push([ST.lastAdm || ADM[0][0], 'Manage \u25be', 'manage']);
  const acc = /^#[0-9a-f]{6}$/i.test(c.accent || '') ? c.accent : '';
  applyTheme(ST.themePreview ?? c.theme, ST.cid);
  if (acc) document.documentElement.style.setProperty('--acc', acc); else document.documentElement.style.removeProperty('--acc');
  document.body.classList.toggle('tv', tab === 'tv');
  const bg = /^https:\/\//.test(c.bannerUrl || '') ? `background-image:linear-gradient(rgba(35,37,31,.6),rgba(35,37,31,.88)),url('${encodeURI(c.bannerUrl).replace(/'/g, '%27')}')` : '';
  if (tab === 'tv') { if (!(ST.drawn === 'tv' && $('#tabbody .tvroot'))) app.innerHTML = '<div id="tabbody"></div>'; ST.shell = null; ST.drawn = tab; return tv(); }
  // Only rebuild the banner and tab bar when they actually change. Rebuilding them on every live update
  // replaced the tab links mid-click, so a tap was sometimes lost.
  const shell = `<div class="hero" style="${bg}"><button class="btn sm sharebtn" data-a="share" data-k="c" data-id="${esc(ST.cid)}"><i aria-hidden="true">\u21AA</i> Share</button><div class="kicker">${dateStr(c) || 'Dates coming soon'}</div><h1>${titleHtml(c)}</h1><div class="where">${esc(c.location)}</div></div><div class="tabs">${tabs.map(t => `<a class="tab ${t[2] ? 'mg' : ''} ${(t[2] ? inAdm : t[0] === tab) ? 'on' : ''}" href="#/c/${ST.cid}/${t[0]}">${t[1]}</a>`).join('')}</div>${TEAM() && inAdm ? `<div class="tabs subtabs">${ADM.map(t => `<a class="tab ${t[0] === tab ? 'on' : ''}" href="#/c/${ST.cid}/${t[0]}">${t[1]}</a>`).join('')}</div>` : ''}`;
  if (ST.shell !== shell || !$('#tabbody')) { app.innerHTML = shell + '<div id="tabbody"></div>'; ST.shell = shell; }
  ST.drawn = tab;
  if ((NEEDS[tab] || []).some(k => k === 'entries' ? TEAM() && !ST.loaded.entries : !ST.loaded[k])) { $('#tabbody').innerHTML = skLines(4); ST.drawn = null; return; }
  ({ck: ckTab, check: checkTab, practice: practiceTab, info, register, live, schedule: scheduleTab, results, media, tv, judge, dash, checkin, run: runControl, scores: scoresTab, prizes: prizesTab, shine: shineTab, setup, vote: () => votePage(/\/vote\/station$/.test(location.hash))}[tab] || info)();
  gateControls();
}
// Moderators only see the buttons for the jobs they have. Each control names its action in data-a; this maps
// actions to jobs (the database rules refuse the rest anyway). Organizers and admins see everything.
const ACT_JOBS = {here: 'present', fp: 'free', fm: 'free', walkin: 'walkin', dp: 'walkin', dm: 'walkin', truck: 'walkin', kidname: 'walkin', wlin: 'walkin', rate: 'pay',
  delentry: '', delcontest: '', resmail: '', genpin: '',
  sjudge: 'judges', addj: 'judges', clearseat: 'judges', relieve: 'judges', swap: 'judges', joff: 'judges', jon: 'judges', jrm: '',
  up: 'order', down: 'order', smove: 'order', st: ['calls', 'order'], rcstart: 'calls',
  editscore: 'editscore', savescore: 'editscore', cancelscore: 'editscore', delscore: 'editscore', dresolve: 'disputes', dlog: 'disputes'};
function actOk(el) {
  if (STAFF()) return true;
  // Judge screen buttons (Call, No-show): a judge in a seat on this course may use them whatever their moderator jobs.
  if (el.dataset.j && (ST.judgeDoc || mySeat(J.courseId)) && ['called', 'back'].includes(el.dataset.v)) return true;
  const a = el.dataset.a; if (a === 'ck') return el.dataset.f === 'tech' ? CAN('tech') : CAN(el.checked ? 'undopay' : ['pay', 'undopay']);
  if (!(a in ACT_JOBS)) return true;
  const job = ACT_JOBS[a]; return !!job && CAN(job);
}
// Screens often redraw only part of a tab (a check-in card opening, the queue moving), so re-check after any change.
let gateT = 0;
afterPaint(() => gateControls());
new MutationObserver(() => { if (!gateT) gateT = requestAnimationFrame(() => { gateT = 0; gateControls(); }); }).observe(document.getElementById('app') || document.body, {childList: true, subtree: true});
function gateControls() {
  if (STAFF() || !TEAM() || !document.body.dataset.tab || !['checkin', 'run', 'scores', 'prizes'].includes(document.body.dataset.tab)) return;
  document.querySelectorAll('#tabbody [data-a]').forEach(el => { if (!actOk(el)) { if (el.dataset.a === 'ck') el.disabled = true; else el.hidden = true; } });
  document.querySelectorAll('#tabbody [data-job]').forEach(el => { el.hidden = !CAN(el.dataset.job); });
  if (!CAN('walkin')) document.querySelectorAll('#tabbody details.drv').forEach(el => { el.hidden = true; });
  if (!CAN('free')) document.querySelectorAll('#tabbody [data-a=fp]').forEach(b => { const st = b.closest('.step'); if (st) st.hidden = true; });
}
// What each logged action says (t = the button, en = its registration when it has one).
const runName = t => ST.runs.find(r => r.id === (t.dataset.r || t.dataset.id))?.display || 'a run';
const LOG_ACTS = {
  here: (t, en) => en && `${en.name} marked ${en.present ? 'not here' : 'present'}`,
  fp: (t, en) => en && `${en.name}: one more free entry`, fm: (t, en) => en && `${en.name}: one less free entry`,
  walkin: () => 'Added a walk-in', wlin: (t, en) => en && `${en.name} moved in from the waitlist`,
  dp: (t, en) => en && `${en.name}: added a driver in ${(ST.c.classes || []).find(k => k.id === t.dataset.k)?.name || 'a class'}`,
  dm: (t, en) => en && `${en.name}: took a driver out of ${(ST.c.classes || []).find(k => k.id === t.dataset.k)?.name || 'a class'}`,
  delentry: (t, en) => en && `Deleted ${en.name}\u2019s registration`,
  st: t => `${runName(t)}: ${({called: 'called', running: 'started', done: 'finished', back: 'sent back to the line', waiting: 'sent back to the line', noshow: 'marked no-show'})[t.dataset.v] || t.dataset.v}`,
  smove: t => `Moved ${runName(t)} in the line`, clearseat: t => `Cleared the judge seats on ${t.dataset.c}`,
  relieve: () => 'Relieved a judge', swap: () => 'Swapped a judge', joff: () => 'Took a judge off duty', jon: () => 'Put a judge back on duty',
  savescore: () => `Changed the score for ${ST.runs.find(r => r.id === ST.editing?.runId)?.display || 'a run'}`, delscore: () => `Deleted the score for ${ST.runs.find(r => r.id === ST.editing?.runId)?.display || 'a run'}`,
  dlog: () => 'Logged a dispute', dresolve: () => 'Resolved a dispute'
};
// Activity log: one line per staff action, in the person's own name. Organizers read it on the Dashboard.
function logAct(act, what) {
  if (!user || !ST.cid || !TEAM()) return;
  db.add(`contests/${ST.cid}/activity`, {by: user.uid, byName: String(jName()).slice(0, 60), act, what: String(what).slice(0, 300), at: Date.now()}).catch(() => {});
}
// ---------- loading skeletons ----------
const skLines = (n = 3) => Array.from({length: n}, (_, i) => `<div class="sk sk-card"><i class="sk-l w${60 + (i * 13) % 35}"></i><i class="sk-l s w${30 + (i * 17) % 40}"></i></div>`).join('');
const skPage = () => `<div class="sk sk-hero"><i class="sk-l w40 s"></i><i class="sk-l w70 big"></i><i class="sk-l w30 s"></i></div><div class="tabs">${'<span class="sk sk-pill"></span>'.repeat(5)}</div>${skLines(4)}`;
const NEEDS = {ck: ['entries', 'runs'], schedule: ['runs'], checkin: ['entries', 'runs'], dash: ['entries', 'runs', 'scores'], live: ['runs', 'scores'], run: ['runs'], judge: ['runs', 'scores'], results: ['runs', 'scores'], scores: ['runs', 'scores'], prizes: ['runs', 'scores', 'entries']};
// Contest days first, then other dates (setup day...). Older events just list their dates.
const shortDay = d => { try { return new Intl.DateTimeFormat('en-US', {timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric'}).format(new Date(d + 'T12:00:00Z')); } catch (e) { return d; } };
const dateStr = c => c.start
  ? [esc(fmtDays(c)), ...(c.dates || []).filter(d => d.date).map(d => `${esc(d.label || 'Also')}: ${esc(shortDay(d.date))}`)].join(' · ')
  : (c.dates || []).filter(d => d.date).map(d => `${esc(d.label || '')} ${esc(d.date)}`).join(' · ');
const regPill = c => { const r = regState(c, now()); return r.open ? '<span class="pill">registration open</span>' : r.why === 'before' ? `<span class="pill w">registration opens ${esc(new Intl.DateTimeFormat('en-US', {timeZone: r.tz, month: 'short', day: 'numeric'}).format(new Date(r.from)))}</span>` : ''; };
// Redraws the page when registration opens or closes while someone is looking at it.
function regTimer(c) {
  clearTimeout(ST.regT); const r = regState(c, now()), next = [r.from, r.until].filter(t => t > now()).sort((a, b) => a - b)[0];
  if (next && next - now() < 864e5) ST.regT = setTimeout(() => { if (ST.c) { ST.drawn = null; draw(ST.tab); } }, next - now() + 500);
}

// ---------- course maps (from the Crawlagon builder) ----------
// Gate markers exactly as placed in the builder (start, numbered, bonus) and the driving line, drawn from above.
function gateCountText(m) { const c = m.counts || {}, nums = Object.keys(c).filter(k => /^\d+$/.test(k)).sort((a, b) => a - b);
  return [c.start ? `${c.start} start` : '', nums.length ? `numbered ${nums.map(n => `${n}\u00d7${c[n]}`).join(', ')}` : '', c.bonus ? `${c.bonus} bonus` : ''].filter(Boolean).join(' \u00b7 ') + ' markers'; }
function courseMapSVG(m) {
  if (!m?.bounds) return '';
  const [x0, y0, x1, y1] = m.bounds, pad = 60, w = x1 - x0 + 2 * pad, h = y1 - y0 + 2 * pad, r = Math.max(w, h) / 45;
  const col = {start: '#1f7a14', number: '#d9480f', bonus: '#1c7ed6', finish: '#111', other: '#888'};
  return `<svg class="cmap" viewBox="${x0 - pad} ${y0 - pad} ${w} ${h}" role="img" aria-label="Course map with gate markers">
    ${m.line?.length ? `<polyline points="${m.line.map(p => p.join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="${r / 2.5}" stroke-dasharray="${r} ${r / 1.5}" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
    ${(m.gates || []).map(g => `<g><circle cx="${g.x}" cy="${g.y}" r="${r}" fill="${col[g.kind] || '#888'}"/><text x="${g.x}" y="${g.y}" dy=".35em" text-anchor="middle" font-size="${r * 1.15}" font-weight="700" fill="#fff">${g.kind === 'number' ? esc(g.label) : g.kind === 'start' ? 'S' : g.kind === 'bonus' ? 'B' : g.kind === 'finish' ? 'F' : '?'}</text></g>`).join('')}
  </svg><div class="cmkey"><span style="--k:#1f7a14">Start</span><span style="--k:#d9480f">Numbered gate</span><span style="--k:#1c7ed6">Bonus</span><span class="sub">dashes: driving line</span></div>`;
}
function regBlock(c) {
  const r = regState(c, now()); regTimer(c);
  if (r.open) return `<div class="row" style="align-items:center"><a class="btn pri" href="#/c/${ST.cid}/register">${ST.mine && !ST.mine.withdrawn ? 'My registration' : 'Register'}</a><span class="sub">${esc(regLine(r))}</span></div>`;
  return `<div class="row" style="align-items:center"><span class="pill w">${esc(regLine(r))}</span>${ST.mine && !ST.mine.withdrawn ? `<a class="btn sm" href="#/c/${ST.cid}/register">My registration</a>` : ''}</div>`;
}
// Discount codes are readable once this driver is checked in.
function perksWatch() {
  if (!ST.mine?.present || ST.perkW || STAFF()) return; ST.perkW = true;
  unsubs.push(db.watch(`contests/${ST.cid}/perks`, l => { ST.perks = l || []; if (ST.tab === 'info') { ST.drawn = null; draw('info'); } }));
}
const voteBanner = c => c.showShine?.on && c.vote?.state === 'open' ? `<div class="card good"><b>Best in Show voting is open!</b> <a class="btn pri" href="#/c/${esc(ST.cid)}/vote">Vote now</a></div>` : '';
function info() {
  const c = ST.c; perksWatch();
  paint($('#tabbody'), `${ST.mine && !ST.mine.present && user ? `<details class="card ckcode"><summary><b>My check-in code</b> <span class="sub">show it at the check-in table</span></summary>${ckCodeHTML(user.uid)}</details>` : ''}${voteBanner(c)}${myCard()}${ST.mine?.present ? perksDriverHTML(ST.perks) : ''}${c.theme === 'rumble' ? '<div class="mrrlogo"><img src="mrr/logo-full.jpg" alt="Mini Rock Rumble"></div>' : ''}${c.scoringSummary ? `<details class="card"><summary><b>How scoring works</b>${c.ruleset?.name ? ` <span class="sub">\u00b7 ${esc(c.ruleset.name)}${c.ruleset.version ? ' ' + esc(c.ruleset.version) : ''}</span>` : ''}</summary><div class="rules">${esc(c.scoringSummary)}</div>${c.ruleset?.source ? `<p class="sub"><a href="${esc(c.ruleset.source)}" target="_blank" rel="noopener">Official rules</a></p>` : ''}</details>` : ''}<div class="card"><div>${dateStr(c)}</div><div class="sub">${esc(c.location)}</div><p class="rules">${esc(c.about)}</p>
   ${regBlock(c)}</div>
   ${(c.courses || []).some(co => co.map) ? `<h2>Courses</h2>${(c.courses || []).filter(co => co.map).map(co => `<details class="card"><summary><b>${esc(co.name)}</b> <span class="sub">${esc(gateCountText(co.map))}</span></summary>${courseMapSVG(co.map)}${co.crawlagon ? `<p><a href="${esc(co.crawlagon)}" target="_blank" rel="noopener">Open in the Crawlagon builder (3D)</a></p>` : ''}</details>`).join('')}` : ''}
   ${c.generalRules ? `<h2>General rules</h2><div class="card rules">${esc(c.generalRules)}</div>` : ''}
   ${prizeInfoHTML()}${bisWinnersHTML()}${c.compId ? sponsorStrip(c.compId) : ''}
   <h2>Classes &amp; Class Rules</h2>${(c.classes || []).map(k => `<details class="card"><summary>${esc(k.name)} <span class="sub">· $${k.feeAdult} (18+) / $${k.feeYoung} (17 &amp; under)</span></summary><div class="rules">${esc(k.rules || 'No class rules posted.')}</div></details>`).join('') || '<p class="muted">Classes coming soon.</p>'}`);
}

// ---------- registration ----------
const reg = {};
function register() {
  const c = ST.c, body = $('#tabbody');
  if (!user) { body.innerHTML = `<div class="card"><p>Please sign in to register.</p><a class="btn pri" href="#/signin">Sign in</a></div>`; return; }
  const mine = ST.mine, rs = regState(c, now()), wd = !!mine?.withdrawn; regTimer(c);
  if (!rs.open && (!mine || wd)) { body.innerHTML = `<div class="card"><span class="pill w">${esc(regLine(rs))}</span>${wd ? '<p>You withdrew from this event.</p>' : ''}</div>`; return; }
  const locked = !rs.open;   // closed, but already registered: details can change, classes can't
  if (ST.profile === undefined) { ST.profile = null; Promise.all([loadProfile(user.uid), loadCars(user.uid)]).then(([p, cars]) => { ST.profile = p || {}; ST.cars = cars;
    if (!ST.mine && p?.first && reg.cid === ST.cid && !reg.typed) { reg.first = p.first; reg.last = p.last || reg.last; } if (ST.tab === 'register') register(); }); }
  if (!reg.init || reg.cid !== ST.cid) {
    Object.assign(reg, {init: true, cid: ST.cid, cars: {}, first: ST.profile?.first || (user.name || '').split(' ')[0] || '', last: ST.profile?.last || (user.name || '').split(' ').slice(1).join(' '), heard: '', prev: '', setup: '', judge: '', adult: '', young: 0, counts: {}, self: {}, kidCounts: {}, carsFor: {}, parent: false, kidNames: [], kidConsent: false, ack: false, age13: false, freeAsk: false, answers: {}}, mine ? mine.form || {} : {});
    if (mine && !mine.form?.self) migrateReg(mine);
    // Older entries kept these two answers as their own fields.
    reg.answers = {...(reg.heard ? {heard: reg.heard} : {}), ...(reg.prev ? {prev: reg.prev} : {}), ...(reg.answers || {})};
    ssRegInit(ST.cid, (ST.ssEntries || []).find(x => x.id === user.uid), true);
  }
  ssRegInit(ST.cid, (ST.ssEntries || []).find(x => x.id === user.uid));
  const F = formOf(c);
  const maxD = 1 + (F.askYoung ? Number(reg.young || 0) : 0);
  const untilTxt = rs.until ? ` until ${esc(fmtWhen(closeShown(rs.until, rs.tz), rs.tz))}` : ' while registration is open';
  body.innerHTML = `${wd ? '<div class="note">You withdrew from this event. If your plans change, register again below.</div>'
    : locked ? '<div class="note"><b>Registration is closed.</b> You can still update your details or withdraw. Classes can\u2019t be changed now; ask an organizer if you need to.</div>'
    : mine ? `<div class="good">You are registered. You can change your entries${untilTxt}.${ST.regMsg?.cid === ST.cid ? '' : calButtons({...mine, uid: user.uid})}</div>` : ''}
  <form id="rf">
  <label class="f">First name</label><input type="text" name="first" value="${esc(reg.first)}" required maxlength="40">
  <label class="f">Last name</label><input type="text" name="last" value="${esc(reg.last)}" required maxlength="40">
  <label class="f">Email</label><input type="email" value="${esc(user.email)}" disabled>
  ${fieldsHTML(F, reg.answers, esc)}
  <label class="f">Are you 18 or older? (sets your entry fee)</label>${radio('adult', ['Yes, 18 or older', 'No, 17 or younger'])}
  ${minorBox()}
  ${F.askYoung ? parentBox(F) : ''}
  ${F.setup ? `<label class="f">${esc(F.setupLabel)}</label>${radio('setup', ['Yes, happy to help', 'No'])}` : ''}
  ${F.judge ? `<label class="f">${esc(F.judgeLabel)}</label>${radio('judge', [['confident', 'Yes, I feel confident judging'], ['learn', "I haven't judged before but I'm willing to learn"], ['no', 'No']])}` : ''}
  ${F.freeAsk && F.freeAskLabel ? `<label class="f"><input type="checkbox" name="freeAsk" ${reg.freeAsk ? 'checked' : ''}> ${esc(F.freeAskLabel)}</label>` : ''}
  <h2>Classes</h2>${ST.cars && !ST.cars.length ? '<p class="sub">Tip: add your cars in <a href="#/me">My garage</a> to pick which car runs each class, and keep your car number between events.</p>' : ''}${F.classIntro ? `<p>${esc(F.classIntro)}</p>` : ''}<p class="sub">${perClass(F) > 1 ? `Choose how many entries (trucks) each driver enters in each class, up to ${perClass(F)}.` : 'Tick the classes each driver enters.'}</p>
  <div id="regcls">${classPicker(F)}</div>
  <div class="regtot" id="regtot">${regTotalHTML()}</div>
  ${ssRegHTML(ST.cars)}
  <label class="f"><input type="checkbox" name="ack" ${reg.ack ? 'checked' : ''}> I have read the rules for the classes I chose.</label>
  <p><button class="btn pri big" type="submit">${mine && !wd ? 'Update registration' : 'Submit registration'}</button></p>
  ${mine && !wd ? (mine.present ? '<p class="sub">You\u2019re checked in. To withdraw now, see the check-in table.</p>' : '<p><button type="button" class="btn warn" data-a="withdraw">Withdraw from this event</button></p>') : ''}<div id="rmsg">${ST.regMsg && ST.regMsg.cid === ST.cid ? ST.regMsg.html : ''}</div></form>`;
  if (locked) body.querySelectorAll('[data-rself], [data-rkid], select[name=young], input[name=adult], input[name=parent]').forEach(x => { x.disabled = true; });
}
// Only someone 17 or younger sees the 12-and-under note and must certify they're 13 or older.
const isMinor = () => String(reg.adult || '').startsWith('No');
const isAdultReg = () => String(reg.adult || '').startsWith('Yes');
function minorBox() {
  if (!isMinor()) return '<div id="minorbox"></div>';
  return `<div id="minorbox"><div class="note minornote">Drivers 12 and under can\u2019t register themselves. A parent or legal guardian registers in their own name and adds them as youth drivers. If you\u2019re 12 or under, please ask your parent or guardian to register for you.</div>
    <label class="f"><input type="checkbox" name="age13" ${reg.age13 ? 'checked' : ''}> I certify that I am 13 years of age or older. <span class="req">*</span></label></div>`;
}
const perClass = F => Math.max(1, Math.min(6, Number(F.perClass) || 1));
const maxKids = F => Math.max(1, Math.min(6, Number(F.maxYoung) || 5));
const kidsOn = () => isAdultReg() && !!reg.parent;
const nKids = F => kidsOn() ? Math.max(1, Math.min(maxKids(F), Number(reg.young) || 1)) : 0;
function parentBox(F) {
  const on = isAdultReg(), n = nKids(F);
  return `<div id="parentbox"><label class="f ${on ? '' : 'off'}"><input type="checkbox" name="parent" ${on ? '' : 'disabled'} ${on && reg.parent ? 'checked' : ''}> Check here if you are a parent bringing youth drivers (12 and under)</label>
  ${kidsOn() ? `<div class="kidbox"><label class="f">How many youth drivers are you bringing?</label><select name="young">${Array.from({length: maxKids(F)}, (_, i) => `<option ${n === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
    <label class="f" style="font-weight:400"><input type="checkbox" name="kidConsent" ${reg.kidConsent ? 'checked' : ''}> I agree my youth drivers\u2019 first names or nicknames may be shown on the event scoreboard, results and score cards.</label>
    ${reg.kidConsent ? `<p class="sub">First name or nickname only, never a last name. Optional.</p>${Array.from({length: n}, (_, j) => `<div class="row kidnick"><span>Youth Driver ${j + 1}</span><input type="text" data-nick="${j}" maxlength="20" placeholder="e.g. Sam or Turbo" value="${esc(reg.kidNames?.[j] || '')}" autocomplete="off"></div>`).join('')}` : '<p class="sub">Without this, they show as Youth Driver 1, 2\u2026 everywhere.</p>'}</div>` : ''}</div>`;
}
const regKid = j => (reg.kidConsent && nick(reg.kidNames?.[j])) || `Youth Driver ${j + 1}`;
function entryCtl(F, val, attrs, fee) {
  const m = perClass(F);
  return m > 1 ? `<select ${attrs}>${Array.from({length: m + 1}, (_, n) => `<option value="${n}" ${Number(val) === n ? 'selected' : ''}>${n ? `${n} entr${n > 1 ? 'ies' : 'y'} \u00d7 $${fee}` : 'Not entering'}</option>`).join('')}</select>`
    : `<label class="ck"><input type="checkbox" ${attrs} ${Number(val) ? 'checked' : ''}> $${fee}</label>`;
}
function classPicker(F) {
  const c = ST.c, n = nKids(F), adult = !isMinor();
  return (c.classes || []).map(k => {
    const mine = Number(reg.self?.[k.id]) || 0, kc = reg.kidCounts?.[k.id] || [], any = mine + kc.slice(0, n).reduce((a, x) => a + (Number(x) || 0), 0);
    return `<div class="regcls"><div class="regclsh"><b>${esc(k.name)}</b> <span class="sub">$${k.feeAdult} adult \u00b7 $${k.feeYoung} youth</span> <span class="spots" data-k="${k.id}">${spotsPill(k)}</span></div>
      <div class="regrow"><span>${n ? 'You' : 'Enter'}</span>${entryCtl(F, mine, `data-rself="${k.id}"`, adult ? k.feeAdult : k.feeYoung)}</div>
      ${Array.from({length: n}, (_, j) => `<div class="regrow"><span>${esc(regKid(j))}</span>${entryCtl(F, kc[j] || 0, `data-rkid="${k.id}" data-j="${j}"`, k.feeYoung)}</div>`).join('')}
      ${any > 0 ? fitLine(k, ST.cars) : ''}${carPickers(k, mine, kc.slice(0, n))}
      ${any > 0 && k.rules ? `<details><summary>Rules for ${esc(k.name)}</summary><div class="rules">${esc(k.rules)}</div></details>` : ''}</div>`;
  }).join('');
}
// One truck picker per entry. The same truck can run for more than one driver ("shared with ...").
function carPickers(k, mine, kc) {
  if (!ST.cars?.length) return '';
  const rows = []; for (let t = 0; t < mine; t++) rows.push({key: `s${t}`, who: mine > 1 ? `You, truck ${t + 1}` : 'You'});
  kc.forEach((n, j) => { for (let t = 0; t < (Number(n) || 0); t++) rows.push({key: `k${j}_${t}`, who: Number(n) > 1 ? `${regKid(j)}, truck ${t + 1}` : regKid(j)}); });
  if (!rows.length) return '';
  setTimeout(liveNumbers, 0);
  // A row nobody has touched starts with the one truck that fits, when there's only one.
  if (ST.profile) rows.forEach(r => { const now = reg.carsFor?.[k.id] || {}; if (now[r.key] !== undefined || (r.key === 's0' && reg.cars?.[k.id])) return;
    const id = onlyTruck(ST.cars, k, Object.values(now)); if (id) reg.carsFor = {...(reg.carsFor || {}), [k.id]: {...now, [r.key]: id}}; });
  const pick = reg.carsFor?.[k.id] || {}, dflt = ST.profile?.carNumber || '';
  const lab = x => `${carNum(x, dflt) ? '#' + carNum(x, dflt) + ' ' : ''}${x.name}`;
  return `<div class="carpicks">${rows.map(r => { const v = pick[r.key] || (r.key === 's0' ? reg.cars?.[k.id] || '' : ''), shared = v ? rows.filter(o => o.key !== r.key && (pick[o.key] || (o.key === 's0' ? reg.cars?.[k.id] : '')) === v).map(o => o.who) : [];
    const car = v && ST.cars.find(x => x.id === v), cc = ccFor(k), own = reg.numFor?.[k.id]?.[r.key];
    const numIn = car && cc ? `<label class="sub numin"># in ${esc(k.name)} <input inputmode="numeric" maxlength="3" data-rnum="${k.id}" data-key="${r.key}" value="${esc(own ?? car.classNumbers?.[cc.id] ?? '')}" placeholder="${esc(carNum(car, dflt))}"></label>` : '';
    return `<div class="regrow carrow"><span class="sub">${esc(r.who)}: car</span><select data-rcar="${k.id}" data-key="${r.key}"><option value="">Not picked yet</option>${truckOptions(ST.cars, k, v, lab)}</select>${numIn}</div>${truckNote(car, k)}${numIn ? `<div class="numnote" data-nn="${k.id}|${r.key}"></div>` : ''}${shared.length ? `<div class="sharednote">Shared with ${esc(shared.join(', '))}</div>` : ''}`; }).join('')}</div>`;
}
// The competition class an event class races for numbers in (none for event-only classes or one-off events).
function ccFor(k) {
  const comp = compById(ST.c?.compId || ''); if (!comp?.classes?.length) return null;
  return eventOnly(k, comp.classes, seasonById(contestSeasonId(ST.c))) ? null : compClassOf(k, comp.classes);
}
// The number a truck races with in a class: what was typed on this form, else the truck's number for that class, else
// its own number (or the driver's default).
function slotNumber(k, key, car) {
  const typed = reg.numFor?.[k.id]?.[key], cc = ccFor(k);
  return String((typed != null && String(typed).trim() !== '' ? typed : '') || (cc && car?.classNumbers?.[cc.id]) || carNum(car, ST.profile?.carNumber) || '').trim();
}
// Live number check under each truck row: free, already yours, or someone else's.
const NUMCACHE = {}; let numTimer = 0;
function liveNumbers() {
  clearTimeout(numTimer);
  numTimer = setTimeout(async () => {
    for (const el of document.querySelectorAll('[data-nn]')) {
      const [kid, key] = el.dataset.nn.split('|'), k = (ST.c.classes || []).find(x => x.id === kid), id = reg.carsFor?.[kid]?.[key] || (key === 's0' ? reg.cars?.[kid] : ''), car = (ST.cars || []).find(x => x.id === id), cc = k && ccFor(k);
      if (!k || !car || !cc) { el.innerHTML = ''; continue; }
      const raw = slotNumber(k, key, car), num = normNumber(raw);
      if (!raw) { el.innerHTML = '<span class="sub">No number yet: type one.</span>'; continue; }
      if (num === null) { el.innerHTML = `<span class="bad">${esc(numberError(raw))}</span>`; continue; }
      const docId = numberDocId(ST.c.compId, cc.id, num);
      if (!(docId in NUMCACHE)) { try { NUMCACHE[docId] = await db.get('numbers/' + docId); } catch (e) { NUMCACHE[docId] = null; } }
      const d = NUMCACHE[docId], cur = el.isConnected ? el : null; if (!cur) continue;
      cur.innerHTML = !d ? `<span class="good">#${esc(num)} is free in ${esc(cc.name)}. It\u2019s yours once you register.</span>`
        : d.uid === user?.uid ? `<span class="good">#${esc(num)} is yours in ${esc(cc.name)}.</span>`
        : `<span class="bad">#${esc(num)} in ${esc(cc.name)} is taken${d.name ? ` (${esc(d.name)})` : ''}. Type another number.</span>`;
    }
  }, 300);
}
// The entry fee before any free entries: the registrant's entries at their rate, youth drivers' at the youth rate.
function regTotalHTML() {
  const F = formOf(ST.c), n = nKids(F), adult = !isMinor(); let tot = 0, cnt = 0;
  (ST.c.classes || []).forEach(k => { const m = Number(reg.self?.[k.id]) || 0, kids = (reg.kidCounts?.[k.id] || []).slice(0, n).reduce((a, x) => a + (Number(x) || 0), 0);
    tot += m * (adult ? k.feeAdult : k.feeYoung) + kids * k.feeYoung; cnt += m + kids; });
  return cnt ? `<b>Total: $${tot}</b> <span class="sub">for ${cnt} entr${cnt === 1 ? 'y' : 'ies'}, paid at check-in</span>` : '<span class="sub">No classes chosen yet.</span>';
}
// Older registrations only had a count per class: the first entry was the registrant's (if 18+), the rest youth drivers.
function migrateReg(m) {
  const self = {}, kc = {}; let kids = Number(m.young) || 0;
  Object.entries(m.counts || {}).forEach(([k, n]) => { n = Number(n) || 0; const mine = m.adult ? Math.min(1, n) : n; if (mine) self[k] = mine; const rest = n - mine; if (rest > 0) { kc[k] = Array.from({length: rest}, () => 1); kids = Math.max(kids, rest); } });
  Object.assign(reg, {self, kidCounts: kc, parent: !!(m.adult && kids), young: kids || 0, kidNames: m.kidNames || [], kidConsent: !!m.kidConsent});
}
function regRedraw(part) {
  const F = formOf(ST.c);
  if (part !== 'cls') { const mb = $('#minorbox'); if (mb) mb.outerHTML = minorBox(); const pb = $('#parentbox'); if (pb && F.askYoung) pb.outerHTML = parentBox(F); }
  const rc = $('#regcls'); if (rc) rc.innerHTML = classPicker(F); liveNumbers();
  const rt = $('#regtot'); if (rt) rt.innerHTML = regTotalHTML();
}
// "3 spots left", "Full: 2 waiting", or your place in the waitlist.
function othersUsage() {
  const u = JSON.parse(JSON.stringify(ST.classUse || {})), m = ST.mine;
  if (m) Object.entries(m.counts || {}).forEach(([k, n]) => { if (u[k]) u[k].used -= n; });
  if (m) Object.keys(m.wait || {}).forEach(k => { if (u[k]) u[k].line = (u[k].line || []).filter(w => w.id !== m.id); });
  return u;
}
function spotsPill(k) {
  const lim = Number(k.limit) || 0; if (!lim) return '';
  const u = ST.classUse?.[k.id], mineWait = ST.mine?.wait?.[k.id];
  if (mineWait?.n) return `<span class="pill w">waitlist: you\u2019re #${placeInLine(ST.classUse || {}, k.id, ST.mine.id) || '?'}</span>`;
  if (!u) return `<span class="pill">limit ${lim}</span>`;
  const left = lim - u.used;
  return left > 0 && !u.waiting ? `<span class="pill">${left} spot${left > 1 ? 's' : ''} left</span>` : `<span class="pill w">full${u.waiting ? ` \u00b7 ${u.waiting} waiting` : ''}: you can join the waitlist</span>`;
}
function radio(name, opts) {
  return '<div class="radio">' + opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<label><input type="radio" name="${name}" value="${esc(v)}" ${reg[name] === v ? 'checked' : ''}> ${esc(l)}</label>`; }).join('') + '</div>';
}
// The numbers this registration races with in competition classes: [{classId, num, holder, name, id, doc}], or a
// string saying what's wrong (a bad number, two of the family on one number, or a number another driver holds).
async function numberCheck(c, counts, self, kidCounts, carsFor, kidIds, kidNames, name) {
  const comp = compById(c.compId || ''), se = seasonById(contestSeasonId(c)), slots = [], dflt = ST.profile?.carNumber || '';
  for (const k of c.classes || []) {
    if (!Number(counts[k.id])) continue;
    const cc = comp?.classes?.length && !eventOnly(k, comp.classes, se) ? compClassOf(k, comp.classes) : null;
    const one = (key, holder, who) => { const car = carsFor[k.id]?.[key], num = car ? car.number : key === 's0' ? dflt : '';
      if (num && normNumber(num) === null) throw `${car ? `${car.name}\u2019s number` : 'Your default car number'} "${num}" isn\u2019t a car number any more. Numbers are 1 to 999, digits only, and 666 isn\u2019t allowed. Change it in My garage, then register.`;
      slots.push({compClassId: cc?.id || '', num, holder, name: who, cls: k.name}); };
    try {
      for (let t = 0; t < (Number(self[k.id]) || 0); t++) one(`s${t}`, `${user.uid}#self`, name);
      (kidCounts[k.id] || []).forEach((n, j) => { for (let t = 0; t < (Number(n) || 0); t++) if (kidIds[j]) one(`k${j}_${t}`, `${user.uid}#kid:${kidIds[j]}`, `${kidNames[j] || 'Youth driver'} (${name})`); });
    } catch (e) { return String(e); }
  }
  if (!c.compId) return [];
  const list = wanted(slots), clash = clashes(list);
  if (clash.length) { const [cid, num] = clash[0].split('~'); return `Two of your drivers would both race #${num} in ${comp.classes.find(x => x.id === cid)?.name || 'one class'}. Each driver in a class needs their own number.`; }
  for (const s of list) {
    s.id = numberDocId(c.compId, s.classId, s.num);
    try { s.doc = await db.get('numbers/' + s.id); } catch (e) { s.doc = null; }
    if (s.doc && s.doc.holder !== s.holder) return `#${s.num} in ${comp.classes.find(x => x.id === s.classId)?.name || 'this class'} belongs to ${s.doc.name || 'another driver'}. Pick a truck with another number, or change the number in My garage.`;
  }
  return list;
}
// Claims new numbers and marks held ones as still in use.
async function claimNumbers(c, list) {
  for (const s of list || []) await (s.doc ? db.set('numbers/' + s.id, {lastAt: Date.now(), name: s.name})
    : db.set('numbers/' + s.id, {compId: c.compId, classId: s.classId, num: s.num, uid: user.uid, holder: s.holder, name: s.name, at: Date.now(), lastAt: Date.now()}, false));
}
async function submitReg(form) {
  const c = ST.c, msg = $('#rmsg'), r = reg;
  // The message sits under the form, below the fold on a phone, so bring it into view.
  const bad = t => { msg.innerHTML = `<div class="note">${esc(t)}</div>`; msg.scrollIntoView({behavior: 'smooth', block: 'center'}); };
  if (!r.first || !r.last) return bad('Please enter your name.');
  const F = formOf(c), miss = missingAnswers(F, r.answers);
  if (!r.adult || (F.setup && !r.setup) || (F.judge && !r.judge)) return bad('Please answer every question.');
  if (miss.length) return bad('Please answer: ' + miss.join(', '));
  if (isMinor() && !r.age13) return bad('Please certify that you are 13 or older. If you are 12 or under, a parent or guardian needs to register for you.');
  // Who's entered where: the registrant's own entries, and each youth driver's (only when a parent is bringing them).
  const nk = F.askYoung ? nKids(F) : 0, cap = perClass(F), self = {}, kidCounts = {};
  (c.classes || []).forEach(k => { const m = Math.min(cap, Number(r.self?.[k.id]) || 0); if (m) self[k.id] = m;
    const a = (r.kidCounts?.[k.id] || []).slice(0, nk).map(x => Math.min(cap, Number(x) || 0)); if (a.some(Boolean)) kidCounts[k.id] = a; });
  const counts = totals(self, kidCounts, nk), total = Object.values(counts).reduce((a, n) => a + n, 0);
  if (!total) return bad('Choose at least one class.');
  const kidNames = r.kidConsent ? Array.from({length: nk}, (_, j) => nick(r.kidNames?.[j])) : [];
  // Each named youth driver keeps one id across events (saved with the parent's profile, matched by nickname), so
  // season standings follow the same kid every time. Unnamed youth drivers go by their place in the list.
  const kidIds = youthIds(nk, kidNames);
  // The truck for each entry, with its name and number as they are now (results keep them even if the garage changes).
  const carsFor = {}, classNums = {}, carOf = (id, kid, key) => { const x = (ST.cars || []).find(c => c.id === id), k = (c.classes || []).find(q => q.id === kid); if (!x) return null;
    const num = k ? slotNumber(k, key, x) : carNum(x, ST.profile?.carNumber), cc = k && ccFor(k);
    // A number typed for this class is remembered on the truck for next time.
    if (cc && String(r.numFor?.[kid]?.[key] ?? '').trim() !== '') { const n = normNumber(num); if (n && n !== normNumber(carNum(x))) (classNums[x.id] ||= {})[cc.id] = n; }
    return {id: x.id, name: x.name, number: normNumber(num) ?? num, build: x.build || '', scale: x.scale || ''}; };
  Object.keys(counts).forEach(k => { const keys = [...Array.from({length: Number(self[k]) || 0}, (_, t) => `s${t}`), ...(kidCounts[k] || []).flatMap((n, j) => Array.from({length: Number(n) || 0}, (_, t) => `k${j}_${t}`))];
    keys.forEach(key => { const id = r.carsFor?.[k]?.[key] || (key === 's0' ? r.cars?.[k] : ''), x = id && carOf(id, k, key); if (x) carsFor[k] = {...(carsFor[k] || {}), [key]: x}; }); });
  if (!r.ack) return bad('Please confirm you read the rules.');
  // Car numbers: 1 to 999, and one driver per number in each competition class (first claim wins).
  const nums = await numberCheck(c, counts, self, kidCounts, carsFor, kidIds, kidNames, `${r.first.trim()} ${r.last.trim()}`); if (typeof nums === 'string') return bad(nums);
  { const ssErr = ssCheck(); if (ssErr) return bad(ssErr); }
  const ssSnap = ssSnapshot();
  const answers = cleanAnswers(F, r.answers);
  // After registration closes, an entry keeps its classes, drivers and fee group exactly; only details change.
  const locked = !regState(c, now()).open && ST.mine && !ST.mine.withdrawn;
  const split = locked ? {fit: ST.mine.counts || {}, wait: ST.mine.wait} : splitRequest(counts, c.classes || [], othersUsage(), ST.mine?.withdrawn ? {} : ST.mine?.wait || {}, Date.now(), ST.mine?.withdrawn ? {} : ST.mine?.counts || {});
  const entry = {uid: user.uid, name: `${r.first.trim()} ${r.last.trim()}`, email: user.email, heard: String(answers.heard || ''), prev: answers.prev === 'Yes',
    setup: F.setup ? String(r.setup).startsWith('Yes') : false, judge: F.judge ? r.judge : 'no', adult: locked ? !!ST.mine.adult : r.adult.startsWith('Yes'), young: locked ? Number(ST.mine.young || 0) : nk, self: locked ? (ST.mine.self || self) : self, kidCounts: locked ? (ST.mine.kidCounts || kidCounts) : kidCounts, kidConsent: !!(nk && r.kidConsent), kidNames, kidIds, carsFor, counts: split.fit, wait: split.wait, ack: true,
    freeAsk: !!(F.freeAsk && r.freeAsk), answers,
    carNumber: String(ST.profile?.carNumber || ''), cars: Object.fromEntries(Object.keys(carsFor).filter(k => carsFor[k].s0).map(k => [k, carsFor[k].s0])),
    ts: Date.now(), present: ST.mine ? !!ST.mine.present : false, free: ST.mine ? ST.mine.free || 0 : 0, ...(ST.mine?.perkMailed ? {perkMailed: ST.mine.perkMailed} : {}),
    ...(ST.mine?.payments ? {payments: ST.mine.payments} : {}), ...(ST.mine?.donations ? {donations: ST.mine.donations} : {}),   // organizers' records stay as they are
    form: {cars: r.cars || {}, carsFor: r.carsFor || {}, first: r.first, last: r.last, setup: r.setup, judge: r.judge, adult: r.adult, young: nk, parent: !!nk, self, kidCounts, kidNames, kidConsent: !!(nk && r.kidConsent), counts, ack: true, age13: true, freeAsk: !!r.freeAsk, answers}};
  if (entry.wait === undefined) delete entry.wait;
  msg.innerHTML = '<p class="muted">Saving…</p>';
  try {
    await db.set(`contests/${ST.cid}/entries/${user.uid}`, entry, false);
    await ssSaveFromForm(user.uid, entry, ssSnap).catch(e => toast('Show and Shine entry not saved: ' + e.message));
    claimNumbers(c, nums).catch(() => {});
    Object.entries(classNums).forEach(([id, m]) => { db.set(`profiles/${user.uid}/cars/${id}`, {classNumbers: m}).catch(() => {}); const x = (ST.cars || []).find(q => q.id === id); if (x) x.classNumbers = {...(x.classNumbers || {}), ...m}; });
    if (ST.newKids?.length) { const kids = [...(ST.profile?.kids || []), ...ST.newKids].slice(-12); ST.newKids = []; saveProfile(user.uid, {kids}).catch(() => {}); ST.profile = {...(ST.profile || {}), kids}; }
    if (!ST.profile?.first || ST.profile.first !== r.first.trim() || ST.profile.last !== r.last.trim()) { saveProfile(user.uid, {first: r.first.trim(), last: r.last.trim()}).catch(() => {}); ST.profile = {...(ST.profile || {}), first: r.first.trim(), last: r.last.trim()}; }
    let emailed = false;
    if (!DEMO) { try { const res = await fetch('/api/confirm', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({contestId: ST.cid, idToken: await db.idToken()})}); emailed = res.ok; } catch (e) {} }
    if (!DEMO) fetch('/api/reg-sync', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: ST.cid})}).catch(() => {});
    const waitK = Object.keys(split.wait).map(k => (c.classes.find(x => x.id === k) || {}).name).filter(Boolean);
    msg.innerHTML = (ST.regMsg = {cid: ST.cid, html: `<div class="good"><h3>${Object.keys(split.fit).length ? 'You\u2019re in!' : 'You\u2019re on the waitlist'}</h3>${waitK.length ? `<p><b>Waitlist:</b> ${esc(waitK.join(', '))} ${waitK.length > 1 ? 'are' : 'is'} full. You\u2019re in line and will be moved in automatically, with an email, if a spot opens.</p>` : ''}${emailed ? 'A confirmation email with your class rules is on its way.' : DEMO ? '(Demo: an email would be sent here.)' : 'We could not send the confirmation email, but your entry is saved.'}${emailed ? ' It includes a calendar invite.' : ''}${calButtons({...entry, uid: user.uid})}</div>`}).html;
    { const el = $('#rmsg'); if (el) { el.innerHTML = ST.regMsg.html; el.scrollIntoView({behavior: 'smooth', block: 'center'}); } }   // the form may have been redrawn while saving
  } catch (e) { bad('Could not save: ' + e.message); }
}

// Add-to-calendar buttons for a registration: Google Calendar (one link per day) and an .ics file for Apple and Outlook.
function calButtons(entry) {
  const c = ST.c; if (!c || !calEvents(c, entry, ST.cid).length) return '';
  const links = googleLinks(c, entry, ST.cid, location.origin), ics = icsText(c, {...entry, email: ''}, {cid: ST.cid, site: location.origin, method: 'PUBLISH', seq: c.calSeq || 0});
  const fname = String(c.name || 'event').replace(/[^\w ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'event';
  return `<div class="calbtns"><b>Add it to your calendar:</b> ${links.map(l => `<a class="btn sm" href="${esc(l.url)}" target="_blank" rel="noopener">Google Calendar${links.length > 1 ? ' \u00b7 ' + esc(shortDay(l.date)) : ''}</a>`).join(' ')}
    <a class="btn sm" href="data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}" download="${esc(fname)}.ics">Apple / Outlook (.ics)</a></div>`;
}
// The calendar changes for drivers when the dates, times, setup days or place change.
const calKey = c => JSON.stringify([c.name, eventDays(c).start || '', eventDays(c).end || '', c.dayStart || '', c.dayEnd || '', tzOf(c), c.location || '', (c.dates || []).filter(d => /set\s*-?up/i.test(d.label || '')).map(d => d.date)]);
async function calUpdate() {
  const n = (ST.entries || []).filter(e => !e.withdrawn).length; if (!n) return;
  const go = await ask({title: 'Update drivers\u2019 calendars?', message: `The date, time or place changed. Send the ${n} registered driver${n === 1 ? '' : 's'} an updated calendar invite by email? Each one counts toward the email plan\u2019s 100 a day.`, ok: 'Send updates', cancel: 'Not now'});
  if (!go) return;
  if (DEMO) return toast(`Demo: ${n} updated invite${n === 1 ? '' : 's'} would be emailed.`);
  let from = 0, sent = 0, err = '';
  try { while (from !== null) { const r = await (await fetch('/api/calendar', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: ST.cid, idToken: await db.idToken(), mode: 'update', from})})).json(); sent += r.sent || 0; err = r.error || ''; from = r.next ?? null; if (err && /limit/.test(err)) break; } }
  catch (x) { err = x.message; }
  toast(err ? `Sent ${sent} updated invite${sent === 1 ? '' : 's'}. ${err}` : `Sent ${sent} updated calendar invite${sent === 1 ? '' : 's'}.`);
}

// ---------- shared helpers: slots ----------
function slotsFor(e) {
  const c = ST.c, out = [], byRun = Object.fromEntries(ST.runs.map(r => [r.id, r]));
  (c.classes || []).forEach(k => { for (let i = 0; i < (e.counts?.[k.id] || 0); i++) {
    const id = `${e.id}_${k.id}_${i}`, run = byRun[id] || {}, who = slotWho(e, k.id, i);
    const young = run.young ?? (who.kid !== null || !e.adult);
    out.push({id, run, k, i, young, kid: who.kid, label: slotLabel(e, k.id, i), fee: young ? k.feeYoung : k.feeAdult, uid: e.id});
  } });
  applyFree(out, e.free || 0); return out;
}
// The truck an entry runs: its own number and name, or the registrant's default number when none is picked.
const runCar = (e, s) => { const c = slotCar(e, s.k.id, s.i); return {carNumber: String(c?.number || e.carNumber || ''), carId: c?.id || '', carName: c?.name || ''}; };
const baseRun = (e, s) => ({uid: e.id, classId: s.k.id, courseId: s.k.courseId, k: s.i, young: s.young, ...runCar(e, s), kid: s.kid ?? null, kidId: s.kid == null ? '' : String(e.kidIds?.[s.kid] || ''), display: s.kid == null ? disp(e.name) : `${kidName(e, s.kid)} (${disp(e.name)})`, present: !!e.present, seq: Date.now() + s.i, state: 'waiting', paid: false, tech: false});
// A run joins the end of its course's line the moment it becomes fully checked in (present, teched, paid or free),
// so someone finishing check-in late doesn't push back people who were ready earlier.
const ready = (r, free) => !!(r.present && r.tech && (r.paid || free));
// Entries a checked-in driver added to their registration afterwards: marking them present made a run for every entry
// they had then, so a newer one has no run yet and won't reach the schedule until someone ticks it on Check-in.
const lateSlots = e => e.present && !e.withdrawn ? slotsFor(e).filter(s => !s.run.uid) : [];
// The check-in desk hears about it at once: a chime and a note on every open screen that can check people in.
const ckDesk = () => TEAM() && ['present', 'tech', 'pay', 'walkin'].some(p => CAN(p));
function regChangeAlert(before, after) {
  if (!ST.c || !ckDesk()) return;
  const old = new Map(before.map(e => [e.id, e]));
  const notes = after.map(e => ({e, ch: regChange(old.get(e.id), e, ST.c.classes || [])})).filter(x => x.ch);
  if (!notes.length) return;
  dingDong(); try { navigator.vibrate?.([300, 120, 300]); } catch (x) {}
  const el = $('#regchg') || Object.assign(document.createElement('div'), {id: 'regchg', className: 'note regchg'}); el.setAttribute('role', 'alert');
  if (!el.isConnected) document.body.appendChild(el);
  const line = ({e, ch}) => `<div><b>${esc(e.name)}</b> changed their registration after check-in.${ch.added.length ? ` Added: ${ch.added.map(x => esc(x.label)).join('; ')}.` : ''}${ch.removed.length ? ` Removed: ${ch.removed.map(x => esc(x.label)).join('; ')}.` : ''}
    <button class="btn sm" data-a="regchgopen" data-id="${e.id}">Open on Check-in</button></div>`;
  el.innerHTML = notes.map(line).join('') + (el.dataset.more ? el.dataset.more : '') + '<button class="btn sm" data-a="regchgx">Dismiss</button>';
  el.dataset.more = notes.map(line).join('') + (el.dataset.more || '');
  el.hidden = false;
}
function joinLine(s, before, after) { return !ready(before, s.free) && ready(after, s.free) && (after.state || 'waiting') === 'waiting' ? {seq: Date.now() + s.i} : {}; }
async function patchRun(e, s, patch) { const base = s.run.uid ? s.run : baseRun(e, s); await db.set(`contests/${ST.cid}/runs/${s.id}`, {...(s.run.uid ? {} : base), ...patch, ...joinLine(s, base, {...base, ...patch})}); }

// ---------- check-in (admin) ----------
function checkin() {
  const c = ST.c;
  let owed = 0, coll = 0;
  ST.entries.forEach(e => { let o = 0, c = 0; slotsFor(e).forEach(s => { if (!s.free) { o += s.fee; if (s.run.paid) c += s.fee; } }); owed += o; coll += collectedOf(e, o, c); });
  const here = ST.entries.filter(e => e.present).length, f = ST.ckf || 'all';
  // The search box and filters are drawn once, so live updates never steal the cursor while typing.
  if (!$('#ckhead')) paint($('#tabbody'), `<div id="ckhead"><div class="row" id="ckstats"></div>
    <div class="row ckbar"><input type="search" id="q" class="grow" placeholder="Search first or last name…" autocomplete="off" enterkeyhint="search" value="${esc(ST.q || '')}"><button class="btn" data-a="walkin">+ Walk-in</button></div>
    <div class="row"><button class="btn sm" data-a="ckscan">\u{1F4F7} Scan a check-in code</button></div>
    <div class="seg ckf">${[['all', 'All'], ['away', 'Not here yet'], ['owes', 'Owes money'], ['tech', 'Needs tech'], ['changed', 'Changed after check-in']].map(([k, l]) => `<button data-a="ckf" data-f="${k}">${l}</button>`).join('')}</div></div><div id="cklist"></div>`);
  const late = ST.entries.filter(e => lateSlots(e).length).length;
  $('#ckstats').innerHTML = (late ? `<button class="pill w" data-a="ckf" data-f="changed">${late} changed after check-in</button>` : '') + `<span class="pill">${here}/${ST.entries.length} here</span><span class="pill" data-job="money">Collected $${coll} of $${owed}</span>` + waitlistHTML();
  document.querySelectorAll('.ckf button').forEach(x => x.classList.toggle('on', x.dataset.f === f));
  ckList();
}
// Waitlists, for organizers: who is waiting for each full class, in order, with a button to move someone in by hand.
function waitlistHTML() {
  const use = classUsage(ST.entries, ST.c.classes || []), rows = (ST.c.classes || []).filter(k => use[k.id]?.line.length);
  if (!rows.length) return '';
  return `<details class="card wl" ${ST.wlOpen ? 'open' : ''} data-a="wlopen"><summary><b>Waitlists</b> <span class="sub">${rows.map(k => `${esc(k.name)}: ${use[k.id].waiting} waiting`).join(' \u00b7 ')}</span></summary>
    ${rows.map(k => `<div class="sec">${esc(k.name)} <span class="sub">${use[k.id].used}/${use[k.id].limit || '\u221e'} entered</span></div>${use[k.id].line.map((w, i) => { const e = ST.entries.find(x => x.id === w.id) || {};
      return `<div class="deck row"><b style="width:26px">${i + 1}</b><div class="grow">${esc(e.name || w.id)} <span class="sub">${w.n} driver${w.n > 1 ? 's' : ''} \u00b7 since ${new Date(w.ts).toLocaleDateString([], {month: 'short', day: 'numeric'})}</span></div><button class="btn sm" data-a="wlin" data-id="${w.id}" data-k="${k.id}">Move in</button></div>`; }).join('')}`).join('')}</details>`;
}
document.addEventListener('toggle', e => { if (e.target.matches?.('details[data-a=actopen]')) ST.actOpen = e.target.open; if (e.target.matches?.('details.wl')) ST.wlOpen = e.target.open; if (e.target.matches?.('details.cmapj')) ST.cmapOpen = e.target.open; }, true);
// Organizer screens keep the public spots-left numbers up to date.
function publishClassUse() {
  if (!TEAM() || !ST.c || !ST.entries) return;
  const use = classUsage(ST.entries, ST.c.classes || []); Object.values(use).forEach(u => { u.line = u.line.map(w => ({id: w.id, n: w.n, ts: w.ts})); });
  if (JSON.stringify(use) === JSON.stringify(ST.classUse)) return;
  ST.classUse = use; db.set(`contests/${ST.cid}/live/classes`, {use, at: Date.now()}, false).catch(() => {});
}
function ckList() {
  const c = ST.c, f = ST.ckf || 'all', words = (ST.q || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const owes = e => slotsFor(e).some(s => !s.free && !s.run.paid), noTech = e => slotsFor(e).some(s => !s.run.tech);
  const es = ST.entries.filter(e => words.every(w => e.name.toLowerCase().split(/\s+/).some(p => p.startsWith(w)) || e.name.toLowerCase().includes(w)))
    .filter(e => f === 'all' || (f === 'away' && !e.present) || (f === 'owes' && owes(e)) || (f === 'tech' && e.present && noTech(e)) || (f === 'changed' && lateSlots(e).length))
    .sort((a, b) => a.name.split(' ').pop().localeCompare(b.name.split(' ').pop()));
  if (es.length === 1 && words.length) ST.open = {...(ST.open || {}), [es[0].id]: true};   // one match: open it straight away
  $('#cklist').innerHTML = (words.length || f !== 'all' ? `<div class="sub">${es.length} match${es.length === 1 ? '' : 'es'}</div>` : '') + (es.map(e => { const ss = slotsFor(e), bal = ss.filter(s => !s.free && !s.run.paid).reduce((a, s) => a + s.fee, 0), open = ST.open?.[e.id];
    return `<div class="card ${e.present ? 'here' : ''}"><div class="row" data-a="tog" data-id="${e.id}" style="cursor:pointer"><div class="grow"><b>${esc(e.name)}</b><div class="sub">${e.withdrawn ? '<span class="pill w">withdrew</span> ' : ''}${ss.length} entr${ss.length === 1 ? 'y' : 'ies'}${e.free ? ' · ' + e.free + ' free' : ''}${e.present ? ' · here' : ''}</div></div><b style="color:var(--${bal ? 'warn' : 'ok'})">${bal ? 'Owes $' + bal : 'Paid'}</b></div>
    ${open ? `<div class="row" style="margin:10px 0"><button class="btn ${e.present ? 'ok' : 'herebtn'}" data-a="here" data-id="${e.id}">${e.present ? '✓ Present' : 'Mark present'}</button>
     ${ssCheckinBit(e)}<span class="step" style="margin-left:auto">Free <button data-a="fm" data-id="${e.id}">−</button><b>${e.free || 0}</b><button data-a="fp" data-id="${e.id}">+</button></span></div>
     ${payCheckinHTML(e)}
     ${kidNamesHTML(e)}
     <div>${e.freeAsk ? `<span class="pill">${esc(formOf(c).freeAskLabel || 'free entry question')}</span>` : ''}${e.setup ? '<span class="pill">setup help</span>' : ''}${e.judge !== 'no' ? '<span class="pill">judge</span>' : ''}${e.young ? `<span class="pill">${e.young} young driver${e.young > 1 ? 's' : ''}</span>` : ''}</div>
     ${ss.map(s => `<div class="ent"><div><b>${esc(s.k.name)}</b><div class="sub">${esc(s.label)} ${e.present && !s.run.uid ? '<span class="pill w">added after check-in</span> ' : ''}${s.free ? '<span class="fee free">FREE</span>' : `<button class="fee" data-a="rate" data-id="${e.id}" data-s="${s.id}">${s.young ? 'youth · $' + s.k.feeYoung : '18+ · $' + s.k.feeAdult}</button>`}</div>${truckPick(e, s)}${moveBit(e, s)}</div>
       <div class="cks">${ck(e.id, s.id, 'paid', 'Paid', s.free || s.run.paid, s.free || methodsOf(ST.c).length > 0)}${ck(e.id, s.id, 'tech', 'Tech', s.run.tech)}</div></div>`).join('')}
     ${(t => t ? `<details class="ans" data-job="contacts"><summary>Form answers</summary>${t}</details>` : '')(answersText(formOf(c), e.answers || (e.heard ? {heard: e.heard, prev: e.prev ? 'Yes' : 'No'} : {}), esc))}<details class="drv" data-id="${e.id}" ${ST.drvOpen?.[e.id] ? 'open' : ''}><summary>Add/Remove Classes</summary>${(c.classes || []).map(k => `<div class="row" style="justify-content:space-between;padding:4px 0"><span>${esc(k.name)}</span><span class="step"><button data-a="dm" data-id="${e.id}" data-k="${k.id}">−</button><b>${e.counts?.[k.id] || 0}</b><button data-a="dp" data-id="${e.id}" data-k="${k.id}">+</button></span></div>`).join('')}<div class="sub">Added drivers default to the $5 rate.</div></details>
     <button class="rm" data-a="delentry" data-id="${e.id}">Delete this registration</button>` : ''}</div>`; }).join('') || `<p class="muted">${ST.entries.length ? 'Nobody matches.' : 'No registrations yet.'}</p>`);
}
const ck = (eid, sid, f, l, on, dis) => `<label class="ck"><input type="checkbox" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''} data-a="ck" data-id="${eid}" data-s="${sid}" data-f="${f}">${l}</label>`;
const entryById = id => ST.entries.find(e => e.id === id);
const slotById = (e, sid) => slotsFor(e).find(s => s.id === sid);
async function setPresent(e) {
  const on = !e.present; presentTick(); await db.set(`contests/${ST.cid}/entries/${e.id}`, {present: on});
  if (on && !e.perkMailed && !DEMO) db.idToken().then(t => fetch('/api/perk-email', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: ST.cid, uid: e.id, idToken: t})})).catch(() => {});
  const ee = {...e, present: on};
  for (const s of slotsFor(ee)) { const base = s.run.uid ? s.run : baseRun(ee, s); await db.set(`contests/${ST.cid}/runs/${s.id}`, {...(s.run.uid ? {} : base), present: on, ...joinLine(s, base, {...base, present: on})}); }
}
async function addDriver(e, kid, d) {
  const counts = {...(e.counts || {})}, n = Math.max(0, (counts[kid] || 0) + d);
  if (d < 0 && (e.counts?.[kid] || 0) > 0) { await db.del(`contests/${ST.cid}/runs/${e.id}_${kid}_${n}`); }
  counts[kid] = n;   // 0 rather than removed: a merge save would keep the old number
  await db.set(`contests/${ST.cid}/entries/${e.id}`, {counts}, true);
  if (d > 0) { const ee = {...e, counts}; const s = slotsFor(ee).find(x => x.k.id === kid && x.i === n - 1); if (s && e.present) await db.set(`contests/${ST.cid}/runs/${s.id}`, {...baseRun(ee, {...s, young: true}), young: true}); }
}
async function walkIn() {
  const name = await ask({title: 'Add a walk-in', message: 'Driver\u2019s first and last name:', placeholder: 'Jamie Smith', ok: 'Add'}); if (!name?.trim()) return;
  const adult = confirm('Is this person 18 or older?\nOK = yes, Cancel = 17 or younger');
  const id = 'walk-' + uid8();
  await db.set(`contests/${ST.cid}/entries/${id}`, {uid: id, name: name.trim(), email: '', heard: 'Walk-in', prev: false, setup: false, judge: 'no', adult, young: 0, counts: {}, ack: true, ts: Date.now(), present: false, free: 0}, false);
  ST.open = {...(ST.open || {}), [id]: true}; ST.q = name.trim(); ST.ckf = 'all'; const qi = $('#q'); if (qi) qi.value = ST.q; checkin();
}

// ---------- run control (admin) ----------
// A driver's name with their car number in front, when they have one: "#12 Alex R."
const dn = x => (x?.carNumber ? '#' + x.carNumber + ' ' : '') + (x?.display || '');
const runsNow = () => ST.runs.map(r => ({...r, courseId: r.courseId || (ST.c.classes.find(k => k.id === r.classId) || {}).courseId}));
function queueNow() {
  const c = ST.c;
  const runs = runsNow();
  // Anyone who can judge: checked-in volunteers, plus anyone who unlocked the Judge tab with the PIN (standby).
  const vols = ST.entries.filter(e => e.present && e.judge && e.judge !== 'no').map(e => ({uid: e.id, name: e.name, tag: 'volunteer', pending: runs.filter(r => r.uid === e.id && r.state === 'waiting').length}));
  (ST.unlocked || []).forEach(j => { const v = vols.find(x => x.uid === j.id); if (v) v.tag = seatCourse(j.id) ? 'seated' : 'standby';
    else vols.push({uid: j.id, name: j.name || (j.email || 'Judge').split('@')[0], tag: seatCourse(j.id) ? 'seated' : 'standby', pending: runs.filter(r => r.uid === j.id && r.state === 'waiting').length}); });
  const rank = schedRank();
  return {runs, q: deriveQueue({runs, courses: c.courses || [], judges: dutyMap(), volunteers: vols, deckSize: c.deckSize || 2, requireTech: !!c.requireTech, rank, ok: callable()}), vols};
}
function runControl() {
  const c = ST.c, {q, vols} = queueNow(), nm = uid => (ST.entries.find(e => e.id === uid) || {}).name || (ST.seats || []).flatMap(x => [x.lead, x.second]).find(x => x?.uid === uid)?.name || (ST.unlocked || []).find(j => j.id === uid)?.name || 'Judge', cls = id => (c.classes.find(k => k.id === id) || {}).name || '';
  const judges = ST.live?.judges || {};
  const deckKey = (c.courses || []).map(co => q.courses[co.id].onDeck[0]?.id || '').join('|'), alertKey = q.alerts.map(a => a.courseId + a.uid).sort().join('|');
  if (ST.rcInit) { if (deckKey !== ST.prevDeck && deckKey.replace(/\|/g, '')) deckSnd(); if (alertKey && alertKey !== ST.prevAlert) reliefAlert(); }
  ST.rcInit = true; ST.prevDeck = deckKey; ST.prevAlert = alertKey;
  const view = ST.rcView || (() => { try { return localStorage.getItem('sb_rcview'); } catch (e) { return null; } })() || 'courses';
  const seg = `<div class="seg"><button class="${view === 'courses' ? 'on' : ''}" data-a="rcview" data-v="courses">Courses</button><button class="${view === 'schedule' ? 'on' : ''}" data-a="rcview" data-v="schedule">Full schedule</button></div>`;
  if (view === 'schedule') { paint($('#tabbody'), seg + checksHTML() + judgeRoster(q.courses, true) + notReady() + schedHTML(schedRows(), true) + '<p class="sub">Drag \u2807 (or use \u25b2\u25bc) to move a run in its course\u2019s line. A judge you pick stays with the run unless they go off duty, take a break, or would be judging family; the schedule then picks someone else.</p>'); return; }
  paint($('#tabbody'), seg + checksHTML() + (q.alerts.length ? q.alerts.map(a => `<div class="note"><b>${esc(nm(a.uid))}</b> is judging ${esc(c.courses.find(x => x.id === a.courseId).name)} but is ${a.reason}. Relieve them. Suggested: ${q.replacements.slice(0, 3).map(v => `<button class="btn sm" data-a="swap" data-c="${a.courseId}" data-u="${a.uid}" data-n="${v.uid}">${esc(v.name)}</button>`).join(' ') || 'no free volunteer present'} <button class="btn sm warn" data-a="relieve" data-c="${a.courseId}" data-u="${a.uid}">Just remove</button></div>`).join('') : '')
  + c.courses.map(co => { const o = q.courses[co.id];
    return `<div class="course"><h3>${esc(co.name)}</h3>
    <div class="sub">Now running</div>${o.running ? `<div class="now">${esc(o.running.display)}</div><div class="sub">${esc(cls(o.running.classId))}</div><button class="btn ok" data-a="st" data-r="${o.running.id}" data-v="done">End run (no score)</button> <button class="btn warn" data-a="st" data-r="${o.running.id}" data-v="back">Back to line</button>` : '<div class="muted">Nobody</div>'}
    <div class="sub" style="margin-top:10px">Called to the line</div>${o.called ? `<div class="now">${esc(dn(o.called))}</div><div class="sub">${esc(cls(o.called.classId))}</div>${seatDoc(co.id).lead?.uid ? `<span class="note">${esc(leadFirst(co.id))} starts this run from the judge screen.</span>` : `<button class="btn pri" data-a="rcstart" data-r="${o.called.id}">Start run</button>`} <button class="btn warn" data-a="st" data-r="${o.called.id}" data-v="back">No-show (to back)</button>${noShowTimer(o.called)}` : '<div class="muted">Nobody</div>'}
    <div class="sub" style="margin-top:10px">On deck (${o.waitingCount} waiting)</div>
    ${o.onDeck.map((r, i) => `<div class="deck row"><div class="grow"><b>${esc(dn(r))}</b> <span class="sub">${esc(cls(r.classId))}</span></div>${i === 0 && !o.called && !o.running ? `<button class="btn pri sm" data-a="st" data-r="${r.id}" data-v="called">Call</button>` : ''}<button class="btn sm" data-a="st" data-r="${r.id}" data-v="back">To back</button></div>`).join('') || '<div class="muted">Nobody ready. Check people in and tick tech.</div>'}
    ${TWO() ? `<div class="sub" style="margin-top:10px">Scoring seats</div><div class="row"><span class="pill">Lead: ${esc(seatDoc(co.id).lead?.name || 'open')}</span><span class="pill">Second: ${esc(seatDoc(co.id).second?.name || 'open')}</span>${seatDoc(co.id).lead || seatDoc(co.id).second ? `<button class="btn sm" data-a="clearseat" data-c="${co.id}">Clear seats</button>` : ''}</div>` : ''}
    <div class="sub" style="margin-top:10px">Judges on duty</div>
    <div class="row">${(dutyMap()[co.id] || []).map(u => `<span class="pill js-${rosterStatus(u, q.courses).key}">${esc(nm(u))} <button class="rm" data-a="relieve" data-c="${co.id}" data-u="${u}">✕</button></span>`).join('') || '<span class="muted">None</span>'}
    <select data-a="addj" data-c="${co.id}"><option value="">+ add judge</option>${vols.filter(v => !(dutyMap()[co.id] || []).includes(v.uid)).map(v => `<option value="${v.uid}">${esc(v.name)} (${v.tag})</option>`).join('')}</select></div></div>`; }).join('')
    + judgeRoster(q.courses, false)
    + '<p class="sub">Judges score on the Judge tab. "End run (no score)" skips scoring; you can add a score later under Scores.</p>');
}
// Tech can change which truck an entry runs (a parent swapping trucks between kids on the day).
// Choices: the trucks this registrant registered, plus "another number".
function entryTrucks(e) {
  const m = new Map(); Object.values(e.carsFor || {}).forEach(o => Object.values(o).forEach(c => { if (c?.id) m.set(c.id, c); })); Object.values(e.cars || {}).forEach(c => { if (c?.id && !m.has(c.id)) m.set(c.id, c); });
  return [...m.values()];
}
function truckPick(e, s) {
  const cur = runCar(e, s), run = s.run.uid ? s.run : null, num = run ? run.carNumber : cur.carNumber, id = run ? run.carId : cur.carId, list = entryTrucks(e);
  const lab = c => `${c.number ? '#' + c.number + ' ' : ''}${c.name || 'Truck'}`;
  return `<div class="sub truckpick">Truck <select data-a="truck" data-id="${esc(e.id)}" data-s="${esc(s.id)}">${list.map(c => `<option value="${esc(c.id)}" ${c.id === id ? 'selected' : ''}>${esc(lab(c))}</option>`).join('')}
    ${!id ? `<option value="" selected>${num ? '#' + esc(num) : 'None picked'}</option>` : ''}<option value="_other">Another number\u2026</option></select></div>`;
}
async function setTruck(t) {
  const e = entryById(t.dataset.id), s = slotById(e, t.dataset.s); if (!e || !s) return;
  let c;
  if (t.value === '_other') { const n = await ask({title: 'Car number', message: `Number of the truck for ${s.label} in ${s.k.name}`, placeholder: 'e.g. 42', ok: 'Use this number'}); if (n === null) { ckList(); return; } c = {id: '', name: '', number: String(n).replace(/[^\w-]/g, '').slice(0, 4)}; }
  else c = entryTrucks(e).find(x => x.id === t.value) || {id: '', name: '', number: e.carNumber || ''};
  c = {...c, build: c.build || '', scale: c.scale || '', moved: !!c.moved};   // a merge save would keep the last truck's
  const key = carKey(slotWho(e, s.k.id, s.i));
  await db.set(`contests/${ST.cid}/entries/${e.id}`, {carsFor: {[s.k.id]: {[key]: c}}});
  await patchRun({...e, carsFor: {...(e.carsFor || {}), [s.k.id]: {...(e.carsFor?.[s.k.id] || {}), [key]: c}}}, s, {carId: c.id || '', carName: c.name || '', carNumber: String(c.number || e.carNumber || '')});
  toast(`${s.label}, ${s.k.name}: ${c.number ? '#' + c.number + ' ' : ''}${c.name || 'truck'} set.`);
}
// Youth drivers at check-in: names only if the parent consented (staff can fill or fix them at the table).
function kidNamesHTML(e) {
  const n = Number(e.young) || 0; if (!n || !e.self) return '';
  if (!e.kidConsent) return `<div class="sub">Youth drivers: ${Array.from({length: n}, (_, j) => `Youth Driver ${j + 1}`).join(', ')} <span class="muted">(no name consent, so no names)</span></div>`;
  return `<details class="ans"><summary>Youth driver names (${Array.from({length: n}, (_, j) => esc(kidName(e, j))).join(', ')})</summary><p class="sub">First name or nickname only. The parent agreed to show these.</p>
    ${Array.from({length: n}, (_, j) => `<div class="row kidnick"><span>Youth Driver ${j + 1}</span><input type="text" maxlength="20" data-a="kidname" data-id="${esc(e.id)}" data-j="${j}" value="${esc(nick(e.kidNames?.[j]))}" placeholder="First name or nickname" autocomplete="off"></div>`).join('')}</details>`;
}
async function saveKidName(t) {
  const e = entryById(t.dataset.id); if (!e?.kidConsent) return;
  const names = Array.from({length: Number(e.young) || 0}, (_, j) => nick(e.kidNames?.[j])); names[Number(t.dataset.j)] = nick(t.value);
  await db.set(`contests/${ST.cid}/entries/${e.id}`, {kidNames: names});
  const ee = {...e, kidNames: names};   // runs already made for this driver show the new name too
  for (const s of slotsFor(ee).filter(s => s.kid === Number(t.dataset.j) && s.run.uid)) await db.set(`contests/${ST.cid}/runs/${s.id}`, {display: `${kidName(ee, s.kid)} (${disp(e.name)})`, kid: s.kid});
  toast('Name saved.');
}
// Entry fees collected from one driver: recorded payments when there are any (never more than their fees), else the Paid boxes.
const collectedOf = (e, fees, ticked) => (e.payments || []).length ? Math.min(fees, (e.payments || []).reduce((a, p) => a + (Number(p.amount) || 0), 0)) : ticked;
// No-show timer: counts down from when a driver is called (Setup \u2192 Check-in \u2192 No-show timer).
const noShowMs = () => ST.c?.noShow?.on ? Math.max(1, Number(ST.c.noShow.mins) || 3) * 60e3 : 0;
function noShowTimer(r) {
  const ms = noShowMs(); if (!ms || !r.calledAt) return '';
  return `<div class="nstimer" data-until="${r.calledAt + ms}"></div>`;
}
function tickNoShow() {
  document.querySelectorAll('.nstimer[data-until]').forEach(el => {
    const left = Number(el.dataset.until) - now(), late = left <= 0, s = Math.ceil(Math.abs(left) / 1000);
    const t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    el.classList.toggle('late', late);
    el.textContent = late ? `No-show: ${t} over the time to reach the line` : `${t} to reach the line`;
  });
}
setInterval(tickNoShow, 1000);
async function setState(rid, v) {
  const r = ST.runs.find(x => x.id === rid), p = `contests/${ST.cid}/runs/${rid}`;
  if (v === 'back') return db.set(p, {state: 'waiting', seq: Date.now(), skips: (r.skips || 0) + 1, upSent: null});
  const ts = {called: 'calledAt', running: 'startedAt', done: 'finishedAt'}[v];
  return db.set(p, {state: v, [ts]: Date.now(), ...(v === 'called' ? {upSent: null} : {})});
}
// A judge just called a driver: ask the server to send their "You're up!" alert now. Judges can't read drivers'
// phone addresses themselves, and an organizer's screen (which otherwise sends it) may not be open.
// Call a driver to the line. Only the run the button was drawn for, only while it is still waiting, and only when
// nobody else is at the line or running on that course: a second tap, or a second judge tapping a Call button that the
// schedule had just moved on to the next driver, must not put two drivers at the line.
async function callRun(btn) {
  const rid = btn.dataset.r, r = runsNow().find(x => x.id === rid); if (!r || btn.disabled) return;
  const busy = runsNow().find(x => x.courseId === r.courseId && x.id !== rid && (x.state === 'called' || x.state === 'running'));
  if (busy) { toast(`${dn(busy)} is already ${busy.state === 'running' ? 'running' : 'at the line'} on this course.`); ST.drawn = null; return draw(ST.tab); }
  if (r.state !== 'waiting') { toast(`${dn(r)} is already ${r.state === 'running' ? 'running' : 'at the line'}.`); return; }
  btn.disabled = true;
  let res;
  try { res = await db.guarded([`contests/${ST.cid}/runs/${rid}`], ([run]) => !run ? 'gone' : run.state !== 'waiting' ? 'not waiting' : {state: 'called', calledAt: Date.now(), upSent: null}); }
  catch (e) { btn.disabled = false; return toast('Could not call the driver. Check the connection and try again.'); }
  if (res !== true) { toast(`${dn(r)} was already called.`); ST.drawn = null; return draw(ST.tab); }
  pushCalled(rid);
}
// After a no-show: call the next driver on deck for that course, if nobody else is at the line or running there.
// Returns {run, snap} (snap = the next run as it was, for undo), or null when nobody was called.
async function callNextAfter(gone) {
  const {q} = queueNow(), o = q.courses[gone.courseId]; if (!o) return null;
  const busy = runsNow().some(x => x.courseId === gone.courseId && x.id !== gone.id && (x.state === 'called' || x.state === 'running'));
  const run = o.onDeck.find(x => x.id !== gone.id && x.state === 'waiting'); if (busy || !run) return null;
  const path = `contests/${ST.cid}/runs/${run.id}`, snap = snapDocs([path])[0];
  let res; try { res = await db.guarded([path], ([r]) => !r ? 'gone' : r.state !== 'waiting' ? 'not waiting' : {state: 'called', calledAt: Date.now(), upSent: null}); } catch (e) { return null; }
  if (res !== true) return null;
  pushCalled(run.id);
  return {run, snap};
}
async function pushCalled(rid, again = true) {
  if (DEMO || !user) return;
  try {
    const r = await fetch('/api/push/called', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: ST.cid, idToken: await db.idToken(), runId: rid})});
    if (r.status === 409 && again) setTimeout(() => pushCalled(rid, false), 2500);
    else if (r.ok) { const j = await r.json().catch(() => ({})); if (j.sent) blog(`phone alert: You're up (run ${rid.slice(-6)})`); }
  } catch (e) {}
}
async function judgeEdit(cid, fn) { const j = JSON.parse(JSON.stringify(ST.live?.judges || {})); fn(j); await db.set(`contests/${ST.cid}/live/state`, {judges: j}, false); }

// ---------- schedule ----------
// Organizers' screens work out the schedule (they can see everyone's full names, which the family rule needs)
// and publish it to live/schedule. Everyone else reads that copy. One organizer screen publishes at a time.
const DEVICE = Math.random().toString(36).slice(2, 10);
// Who an account is in this contest. A judge's Google name can differ from their registration, and they may be signed in
// on a different account (Google vs email code), so people are matched by account or email and named by their registration.
let ID_C = null;
function ID() {
  const e = ST.entries || [], j = ST.unlocked || [], s = ST.seats || [];
  if (!ID_C || ID_C.e !== e || ID_C.j !== j || ID_C.s !== s || ID_C.u !== user) ID_C = {e, j, s, u: user, id: makeIdentity({entries: e, judges: j, seats: s, me: user})};
  return ID_C.id;
}
const personName = uid => ID().nameOf(uid);
const samePerson = (a, b) => ID().samePerson(a, b);
const isMe = uid => !!user && samePerson(uid, user.uid);
const shortName = n => { const w = String(n || '').trim().split(/\s+/).filter(Boolean); return w.length > 1 ? `${w[0]} ${w[w.length - 1][0]}.` : (w[0] || 'Judge'); };
const judgeLabel = u => ST.sched?.names?.[u] || shortName(personName(u));
const fmtClock = ms => new Date(ms).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
function onDutyJudges() {
  const ids = new Set();
  (ST.unlocked || []).forEach(j => ids.add(j.id));
  (ST.seats || []).forEach(s => ['lead', 'second'].forEach(k => { if (s[k]?.uid) ids.add(s[k].uid); }));
  Object.values(ST.live?.judges || {}).flat().forEach(u => ids.add(u));
  (ST.unlocked || []).filter(j => j.off).forEach(j => ids.delete(j.id));
  (ST.breaks || []).filter(b => b.status === 'open').forEach(b => ids.delete(b.uid));   // asked for a break: not planned for later runs
  return [...ids].sort();
}
function seatsNow() {
  const m = {}, two = TWO(), duty = dutyMap();
  (ST.c.courses || []).forEach(co => { const s = seatDoc(co.id); m[co.id] = two ? [s.lead?.uid || null, s.second?.uid || null] : [s.lead?.uid || (duty[co.id] || [])[0] || null]; });
  return m;
}
function judgeLoads() {
  const l = {}, fin = new Map((ST.scores || []).filter(s => s.status === 'final').map(s => [s.runId || s.id, s]));
  fin.forEach(s => { if (s.judgeUid) l[s.judgeUid] = (l[s.judgeUid] || 0) + 1; });
  if (TWO()) (ST.cards || []).forEach(cd => { const i = cd.id.lastIndexOf('_'), rid = cd.id.slice(0, i), u = cd.id.slice(i + 1), s = fin.get(rid); if (s && u !== s.judgeUid) l[u] = (l[u] || 0) + 1; });
  return l;
}
// Fully checked in: present, through tech, and paid (or the run is one of their free entries).
// Competition hours (judges' and moderators' alerts): an organizer's screen keeps the contest's saved liveWins up to date,
// so events set up before this existed, or edited elsewhere, get them without a re-save.
let liveSynced = '';
function liveSync(cid, c) {
  if (DEMO || !c || !user || !isStaffOf(c)) return;
  const lw = liveWins(c), want = JSON.stringify(lw || null), have = JSON.stringify(c.liveWins || null);
  if (want === have || liveSynced === cid + want) return;
  liveSynced = cid + want;
  db.set('contests/' + cid, {liveWins: lw || null}).catch(() => {});
}
// Only fully checked-in runs go on the schedule and can be called.
function freeRunIds() { const s = new Set(); (ST.entries || []).forEach(e => slotsFor(e).forEach(x => { if (x.free) s.add(x.id); })); return s; }
function checkStatus(r, free = freeRunIds()) { const miss = []; if (!r.present) miss.push('not here'); if (!r.tech) miss.push('no tech'); if (!r.paid && !free.has(r.id)) miss.push('not paid'); return miss; }
let PLAN = null, PLANKEY = '';
function schedPlan(withJudges = true) {
  const c = ST.c; if (!c) return null;
  const free = withJudges ? freeRunIds() : new Set(), runs = runsNow().filter(r => r.state !== 'waiting' || !checkStatus(r, free).length), duty = withJudges ? onDutyJudges() : [], seats = withJudges ? seatsNow() : {}, loads = withJudges ? judgeLoads() : {};
  const key = JSON.stringify([withJudges, Math.floor(now() / 60e3), runs.map(r => [r.id, r.state, r.seq, !!r.present, !!r.tech, !!r.paid, r.calledAt || 0, r.courseId, r.judges || null, !!r.judgesPinned, !!r.pinOrder, r.uid]),
    duty, seats, loads, TWO(), c.minGap, c.judgeBlock, (c.courses || []).map(x => x.id), withJudges ? duty.map(personName).concat(runs.map(r => personName(r.uid))) : 0]);
  if (key === PLANKEY && PLAN) return PLAN;
  PLANKEY = key;
  PLAN = planSchedule({now: now(), courses: c.courses || [], runs, slots: TWO() ? 2 : 1, minGap: Number(c.minGap ?? 2), cycle: cycleTimes(runs, c.courses || [], Number(c.timeLimitSec) || 480),
    nameOf: personName, personOf: uid => ID().personKey(uid), onDuty: duty, seats, loads, balance: Number(c.judgeBlock ?? 4)});
  return PLAN;
}
// The rows everyone works from: organizers use their own fresh plan; others use the published copy, or work out the order alone.
function schedRows() {
  if (!ST.c) return [];
  if (TEAM()) return schedPlan(true)?.rows || [];
  const p = ST.sched; if (p?.rows && now() - (p.at || 0) < 10 * 60e3) return p.rows;
  return schedPlan(false)?.rows || [];
}
function schedRank() { const r = schedRows(); return r.length ? Object.fromEntries(r.map((x, i) => [x.id, i])) : null; }
// May this run be called now? It must be on the schedule, and its driver must have had their rest since their last run
// (unless an organizer placed it by hand).
function callable() { const m = new Map(schedRows().map(r => [r.id, r])), t = now(); return r => { const x = m.get(r.id); return !!x && (x.pinOrder || !x.restUntil || t >= x.restUntil); }; }

// ---- publishing, and phone alerts ----
let pubT = null, pubKey = '', pubBusy = false;
function publishSoon() { if (!ST.c || !TEAM() || pubT) return; pubT = setTimeout(() => { pubT = null; publishSched(); }, 1200); }   // at most once per 1.2 s, however often the screen redraws
setInterval(() => { if (ST.c && TEAM() && !document.hidden) publishSched(); }, 20e3);
async function publishSched() {
  if (pubBusy || !ST.c || !TEAM() || !user || document.hidden || !ST.loaded.runs) return;
  const L = ST.sched?.pub, t = now();
  if (L && L.dev !== DEVICE && t - (L.ts || 0) < 50e3) return;   // another organizer's screen is keeping the schedule
  const rows = schedRows(), names = {};
  rows.forEach(r => (r.judges || []).forEach(u => { if (u) names[u] = shortName(personName(u)); }));
  const key = JSON.stringify(rows.map(r => [r.id, r.courseId, r.state, r.present, r.judges, r.flags, Math.round(r.start / 60e3)]));
  if (key === pubKey && L?.dev === DEVICE && t - (L.ts || 0) < 45e3) return;
  pubBusy = true;
  try {
    const sent = {...(ST.sched?.sent || {})}, msgs = alertsFor(ST.sched?.rows || [], rows, sent);
    Object.keys(sent).forEach(k => { const id = k.split(':')[0]; if (!k.endsWith(':moved') && !rows.some(r => r.id === id)) delete sent[k]; });
    pubKey = key;
    await db.set(`contests/${ST.cid}/live/schedule`, {rows, names, sent, at: t, pub: {dev: DEVICE, ts: t}}, false);
    if (msgs.length) sendPush(msgs);
  } catch (e) { blog('schedule publish failed: ' + (e.message || e)); console.warn('schedule publish failed', e); } finally { pubBusy = false; }
}
// Who needs a phone alert: their run was called, they're 2 or fewer runs away, or their place in line changed.
function alertsFor(prev, next, sent) {
  const msgs = [], t = now(), course = id => (ST.c.courses || []).find(x => x.id === id)?.name || 'the course';
  next.forEach((r, i) => {
    if (!r.uid) return;
    if (r.state === 'called') { if ((ST.runs || []).find(x => x.id === r.id)?.upSent) sent[r.id + ':up'] = sent[r.id + ':up'] || t; if (!sent[r.id + ':up']) { sent[r.id + ':up'] = t; msgs.push({uid: r.uid, ...upAlert(r, course(r.courseId)), tag: 'run-' + r.id}); } return; }
    if (r.state !== 'waiting') return;
    const ahead = next.slice(0, i).filter(x => x.courseId === r.courseId).length;
    if (r.present && ahead <= 2 && !sent[r.id + ':soon']) { sent[r.id + ':soon'] = t; msgs.push({uid: r.uid, ...soonAlert(r, ahead, course(r.courseId)), tag: 'run-' + r.id}); return; }
    if (prev.length && orderChanged(prev, next, r.id) && t - (sent[r.uid + ':moved'] || 0) > 120e3) {
      sent[r.uid + ':moved'] = t;
      msgs.push({uid: r.uid, title: 'Your run order changed', body: `${r.display}: now #${ahead + 1} on ${course(r.courseId)}, about ${fmtClock(r.start)}.`, tag: 'order-' + r.uid});
    }
  });
  return msgs;
}
async function sendPush(msgs) {
  msgs.forEach(m => blog(`phone alert: ${m.title} (${m.uid.slice(-6)})`));
  if (DEMO) return;
  try { await fetch('/api/push', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: ST.cid, idToken: await db.idToken(), msgs: msgs.slice(0, 60)})}); } catch (e) {}
}
// A new published schedule: redraw, update judges' seat prompts, and tell this driver if their place changed.
function schedArrived(prev, s) {
  if (user && prev?.rows && s?.rows && s.pub?.dev !== DEVICE) {
    const moved = s.rows.filter(r => isMe(r.uid) && r.state === 'waiting' && orderChanged(prev.rows, s.rows, r.id));
    if (moved.length) {
      const r = moved[0], ahead = s.rows.slice(0, s.rows.indexOf(r)).filter(x => x.courseId === r.courseId).length;
      deckSnd(); try { navigator.vibrate?.([200, 100, 200]); } catch (e) {}
      toast(`Your run order changed: ${r.display} is now #${ahead + 1}, about ${fmtClock(r.start)}. See the Schedule tab.`, null, 9000);
    }
  }
  swapBanner();
  if (['schedule', 'run'].includes(ST.tab) && !ST.dragging) draw(ST.tab);
}

// ---- judges: "you're scheduled for the next run" ----
let swapSeen = new Set();
function swapBanner() {
  const el = $('#swp'); if (!el) return;
  const rows = ST.sched?.rows, iJudge = !!ST.judgeDoc || (ST.seats || []).some(s => s.lead?.uid === user?.uid || s.second?.uid === user?.uid);
  if (!user || !ST.c || !iJudge) { el.hidden = true; el.innerHTML = ''; return; }
  const items = [];
  (ST.c.courses || []).forEach(co => {
    if (!rows) return;
    if (rows.some(r => r.courseId === co.id && r.state === 'running')) return;   // never swap mid-run
    const r = rows.find(x => x.courseId === co.id && x.state === 'called') || rows.find(x => x.courseId === co.id && x.state === 'waiting' && x.present);
    if (!r) return; const sd = seatDoc(co.id);
    (r.judges || []).forEach((u, s) => {
      const k = s ? 'second' : 'lead', label = TWO() ? (s ? 'second seat' : 'lead seat') : 'judge seat';
      if (u === user.uid && sd[k]?.uid !== user.uid) items.push({key: r.id + k, take: true, c: co.id, k, html: `You’re scheduled to judge <b>${esc(r.display)}</b> on ${esc(co.name)} (${label}). <button class="btn pri sm" data-a="swtake" data-cid="${ST.cid}" data-c="${co.id}" data-k="${k}">Take the ${label}</button>`});
      else if (u && u !== user.uid && sd[k]?.uid === user.uid) items.push({key: r.id + k + 'o', html: `<b>${esc(judgeLabel(u))}</b> is scheduled to judge <b>${esc(r.display)}</b> in your ${label}. Hand it over when they get there.`});
      else if (!u && sd[k]?.uid === user.uid && !myBreak()) items.push({key: r.id + k + 'n', html: `You can’t judge <b>${esc(r.display)}</b> (your own run, family, or you’re driving then) and no other judge is free for your ${label}. Ask an organizer to find one before this run starts.`});
    });
  });
  // An empty seat: every standby judge (on duty, not seated, no break) is asked, whatever the schedule says.
  if (ST.judgeDoc && !ST.judgeDoc.off && !dutyCourse(user.uid) && !myBreak()) {
    openSeats({courses: ST.c.courses || [], seats: seatsNow(), slots: TWO() ? 2 : 1, runs: ST.runs || []}).forEach(({courseId, seat}) => {
      if (items.some(i => i.take && i.c === courseId && i.k === seat)) return;   // already asked by name above
      const co = ST.c.courses.find(x => x.id === courseId), label = TWO() ? seat + ' seat' : 'judge seat';
      items.push({key: 'open' + courseId + seat, take: true, c: courseId, k: seat, html: `The <b>${label}</b> on ${esc(co.name)} is empty. <button class="btn pri sm" data-a="swtake" data-cid="${ST.cid}" data-c="${courseId}" data-k="${seat}" data-open="1">Take the ${label}</button>`});
    });
  }
  [...swapSeen].forEach(k => { if (k.startsWith('open') && !items.some(i => i.key === k)) swapSeen.delete(k); });   // ding again if it empties again later
  if (!items.length) { el.hidden = true; el.innerHTML = ''; return; }
  if (items.some(i => i.take && !swapSeen.has(i.key))) { dingDong(); try { navigator.vibrate?.([300, 120, 300]); } catch (e) {} }
  items.forEach(i => swapSeen.add(i.key));
  el.hidden = false; el.innerHTML = items.map(i => `<div class="brkrow"><span>${i.html}</span></div>`).join('');
}

// ---- the schedule table ----
function schedHTML(rows, staff) {
  const c = ST.c, cls = id => (c.classes.find(k => k.id === id) || {}).name || '', course = id => (c.courses.find(x => x.id === id) || {}).name || '';
  const t = now(), slots = TWO() ? 2 : 1, duty = staff ? onDutyJudges() : [], runOf = id => ST.runs.find(x => x.id === id) || {};
  const loads = staff ? (PLAN?.loads || {}) : {};
  const fc = ST.schedCourse || '', mineOnly = !staff && ST.schedMine && user;
  const list = rows.map((r, i) => ({r, n: i + 1})).filter(({r}) => (!fc || r.courseId === fc) && (!mineOnly || isMe(r.uid)));
  const when = r => r.state === 'running' ? '<b>Running</b>' : r.state === 'called' ? '<b>At the line</b>' : `${fmtClock(r.start)}<small>${r.start - t < 60e3 ? 'next' : `in ${Math.round((r.start - t) / 60e3)} min`}</small>`;
  const flag = (r) => [
    staff && r.flags.includes('tight') ? '<span class="pill w" title="Less time than the setting between this driver’s runs">close to their other run</span>' : '',
    staff && r.flags.includes('swap-in') ? '<span class="pill" title="The usual judge is family or busy, so someone sits in for this run">swap for this run</span>' : '',
    staff && r.flags.includes('no-judge') ? '<span class="pill w">no judge available</span>' : '',
    staff && r.flags.includes('judge-changed') ? '<span class="pill w" title="The judge you picked can’t do this run now">picked judge changed</span>' : ''].join('');
  const jcell = r => {
    if (!staff) return '';
    if (r.state !== 'waiting') return `<div class="sj">${(r.judges || []).map(u => u ? esc(judgeLabel(u)) : '<span class="muted">none</span>').join('<br>')}</div>`;
    const run = runOf(r.id), pins = run.judgesPinned ? (run.judges || []) : [], who = personName(r.uid);
    return `<div class="sj">${Array.from({length: slots}, (_, s) => { const auto = r.judges?.[s];
      return `<span class="sjslot" data-r="${r.id}" data-s="${s}">${slots > 1 ? `<small>${s ? '2nd' : 'Lead'}</small>` : ''}<select data-a="sjudge" data-r="${r.id}" data-s="${s}" aria-label="Judge for ${esc(r.display)}">
        <option value="">${pins[s] ? 'Auto' : 'Auto: ' + esc(auto ? judgeLabel(auto) : 'none')}</option>
        ${duty.map(u => { const own = samePerson(u, r.uid), fam = own || sameFamily(personName(u), who); return `<option value="${u}" ${pins[s] === u ? 'selected' : ''} ${fam ? 'disabled' : ''}>${esc(shortName(personName(u)))}${own ? ' (own run)' : fam ? ' (family)' : ` · ${loads[u] || 0}`}</option>`; }).join('')}
      </select>${r.swap?.[s] ? '<span class="pill" title="Not the judge in this seat right now; they’ll be asked to swap in">swap in</span>' : ''}</span>`; }).join('')}</div>`;
  };
  const body = list.map(({r, n}) => `<div class="srow ${isMe(r.uid) ? 'mine' : ''} st-${r.state}" data-r="${r.id}" data-st="${r.state}">
    ${staff ? (r.state === 'waiting' ? `<span class="sh" data-drag="${r.id}" title="Drag to move" aria-hidden="true">⠇</span>` : '<span></span>') : ''}
    ${staff ? `<span class="sn">${n}</span>` : ''}<span class="stime">${when(r)}</span>
    <span class="sname"><b>${esc(dn(r))}</b><small>${esc(cls(r.classId))} · ${esc(course(r.courseId))}</small>${flag(r)}</span>
    ${jcell(r)}
    ${staff ? (r.state === 'waiting' ? `<span class="smv"><button class="btn sm" data-a="smove" data-r="${r.id}" data-d="-1" aria-label="Move up">▲</button><button class="btn sm" data-a="smove" data-r="${r.id}" data-d="1" aria-label="Move down">▼</button></span>` : '<span></span>') : ''}
  </div>`).join('');
  const filters = `<div class="row schedf"><span class="sub">Course</span><button class="chip ${fc ? '' : 'on'}" data-a="schedc" data-v="">All</button>${(c.courses || []).map(co => `<button class="chip ${fc === co.id ? 'on' : ''}" data-a="schedc" data-v="${co.id}">${esc(co.name)}</button>`).join('')}
    ${!staff && user && rows.some(r => isMe(r.uid)) ? `<span class="sub" style="margin-left:8px">Show</span><button class="chip ${ST.schedMine ? '' : 'on'}" data-a="schedmine" data-v="" aria-pressed="${ST.schedMine ? 'false' : 'true'}">Everyone</button><button class="chip ${ST.schedMine ? 'on' : ''}" data-a="schedmine" data-v="1" aria-pressed="${ST.schedMine ? 'true' : 'false'}">My runs</button>` : ''}</div>`;
  const empty = ST.runs.length && ST.runs.every(r => r.state === 'done' || r.state === 'noshow') ? `All runs are finished. <a href="#/c/${ST.cid}/results">See the results</a>.` : 'No runs on the schedule yet. Runs appear once the driver is checked in, teched and paid.';
  return filters + `<div class="sched ${staff ? 'staff' : ''} slots${slots}">${body || `<div class="muted" style="padding:12px">${empty}</div>`}</div>`;
}
function notReady() {
  const free = freeRunIds(), cls = id => (ST.c.classes.find(k => k.id === id) || {}).name || '';
  // A class pointing at a course that no longer exists (or none) would drop its runs from the schedule without a word.
  const onCourse = r => (ST.c.courses || []).some(co => co.id === r.courseId);
  const list = runsNow().filter(r => r.state === 'waiting').map(r => ({r, miss: [...checkStatus(r, free), ...(onCourse(r) ? [] : ['no course: pick one for this class in Setup'])]})).filter(x => x.miss.length)
    .concat((ST.entries || []).flatMap(e => lateSlots(e).map(s => ({r: {display: s.label, classId: s.k.id}, miss: ['added after check-in: tick it on Check-in']}))));
  if (!list.length) return '';
  return `<details class="card"><summary><b>${list.length} run${list.length > 1 ? 's' : ''} not on the schedule yet</b> <span class="sub">\u00b7 they join when the driver is marked present, teched and paid on Check-in</span></summary>
    ${list.map(({r, miss}) => `<div class="deck row"><div class="grow"><b>${esc(r.display)}</b> <span class="sub">${esc(cls(r.classId))}</span></div>${miss.map(m => `<span class="pill w">${m}</span>`).join('')}</div>`).join('')}</details>`;
}
// Where one judge stands right now: {key, note} for the roster colors (see lib/roster.js).
function rosterStatus(u, courses) {
  let seat = '', assigned = '';
  Object.entries(seatsNow()).forEach(([co, us]) => { const i = us.indexOf(u); if (i >= 0) seat = (TWO() ? (i ? 'Second, ' : 'Lead, ') : '') + courseName(co); });
  if (!seat) { const co = dutyCourse(u); if (co) assigned = courseName(co); }
  return judgeStatus({off: (ST.unlocked || []).some(j => j.id === u && j.off), onBreak: (ST.breaks || []).some(b => b.uid === u && b.status === 'open'), seat, assigned, run: nextRun(courses, uid => samePerson(uid, u))});
}
// Every judge at the event, color coded. drag: the schedule view, where a judge can be dragged onto a run.
function judgeRoster(courses, drag) {
  const ids = new Set([...onDutyJudges(), ...(ST.unlocked || []).map(j => j.id), ...Object.values(dutyMap()).flat()]), loads = PLAN?.loads || {};
  const list = sortRoster([...ids].map(u => ({u, name: shortName(personName(u)), pinOff: (ST.unlocked || []).some(j => j.id === u && j.off), ...rosterStatus(u, courses)})));
  return `<div class="card"><b>Judge roster</b> <span class="sub">· number = runs scored or scheduled.${drag ? ' Drag a judge onto a run, or pick from its list.' : ''}</span>
   ${list.length ? `<div class="row jkey">${ROSTER.map(k => `<span><i class="jdot js-${k.key}"></i>${k.label} <b>${list.filter(x => x.key === k.key).length}</b></span>`).join('')}</div>` : ''}
   <div class="row jpal">${list.map(x => `<span class="jchip js-${x.key}" ${drag && x.key !== 'off' ? 'draggable="true"' : ''} data-u="${x.u}"><span>${esc(x.name)} <b>${loads[x.u] || 0}</b><small>${esc(x.note)}</small></span>${x.pinOff ? `<button class="jbtn" data-a="jon" data-u="${x.u}">On duty</button>` : `<button class="jbtn" data-a="joff" data-u="${x.u}" title="Off duty" aria-label="Take ${esc(x.name)} off duty">✕</button>`}</span>`).join('') || '<span class="muted">No judges yet. Judges unlock the Judge tab with the PIN.</span>'}</div>${removeJudgesHTML()}</div>`;
}
// Organizers and admins can take a judge off the event's PIN list: off duty, out of any seat, and they must enter the PIN again.
function removeJudgesHTML() {
  const list = STAFF() ? (ST.unlocked || []) : []; if (!list.length) return '';
  const st = j => { const co = seatCourse(j.id), k = co && (seatDoc(co).lead?.uid === j.id ? 'lead' : 'second'); return co ? `${k} seat, ${(ST.c.courses || []).find(x => x.id === co)?.name || 'a course'}${courseBusy(co) ? ', mid-run' : ''}` : j.off ? 'off duty' : 'standby'; };
  return `<details class="jrmlist"><summary class="sub">Remove a judge (${list.length} signed in with the PIN)</summary>
    ${[...list].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))).map(j => `<div class="deck row"><div class="grow"><b>${esc(j.name || (j.email || 'Judge').split('@')[0])}</b> <span class="sub">${esc(st(j))}</span></div><button class="btn sm warn" data-a="jrm" data-u="${j.id}">Remove</button></div>`).join('')}
    <p class="sub">Removing takes them off judging and out of any seat. They have to enter the judge PIN again to come back.</p></details>`;
}
async function removeJudge(uid) {
  const j = (ST.unlocked || []).find(x => x.id === uid), name = j?.name || personName(uid) || 'this judge';
  const co = seatCourse(uid), busy = co && courseBusy(co), cname = (ST.c.courses || []).find(x => x.id === co)?.name || 'their course';
  const msg = busy
    ? `${name} is judging a run on ${cname} right now. Removing them drops them out of the seat mid-run: seat another judge to finish it, or use "Back to line" to rerun it.\n\nThey will need to enter the judge PIN again to judge.`
    : `${name} will be taken off judging${co ? ' and out of their seat on ' + cname : ''}. They will need to enter the judge PIN again to judge.`;
  if (!await ask({title: busy ? 'Judge is mid-run' : 'Remove judge?', message: msg, ok: busy ? 'Remove anyway' : 'Remove', danger: true, input: false})) return;
  try {
    await db.del(`contests/${ST.cid}/judges/${uid}`);
    for (const s of (ST.seats || [])) for (const k of ['lead', 'second']) if (s[k]?.uid === uid) await db.set(`contests/${ST.cid}/seats/${s.id}`, {[k]: null});
    if (Object.values(ST.live?.judges || {}).flat().includes(uid)) await judgeEdit(0, m => Object.keys(m).forEach(c => { m[c] = (m[c] || []).filter(x => x !== uid); }));
    for (const r of ST.runs.filter(r => r.state !== 'done' && r.judgesPinned && (r.judges || []).includes(uid))) {
      const arr = (r.judges || []).map(x => x === uid ? null : x); await db.set(`contests/${ST.cid}/runs/${r.id}`, {judges: arr, judgesPinned: arr.some(Boolean)});
    }
    db.del(`contests/${ST.cid}/pinTries/${uid}`).catch(() => {});   // a fresh set of PIN tries when they come back
    logAct('judges', `Removed judge ${name}`);
    toast(`${name} removed from judging. They need the PIN to come back.`);
  } catch (e) { toast('Could not remove the judge: ' + (e.message || e)); }
}
function scheduleTab() {
  const rows = schedRows(), mine = user ? rows.filter(r => isMe(r.uid)) : [];
  paint($('#tabbody'), (mine.length || user ? pushCard() : '') + `<p class="sub">Times are estimates and update as the day goes on. Order can change (walk-ins, breaks, schedule fixes).</p>` + schedHTML(rows, false));
  if (mine.length || user) pushState();
}
// Move a run in its course's line and save the new order. Its judges come along with it when they can.
async function reorderCourse(list, movedId) {
  const runs = list.map(x => ST.runs.find(r => r.id === x.id)).filter(Boolean), seqs = runs.map(r => Number(r.seq) || 0).sort((a, b) => a - b);
  for (let i = 1; i < seqs.length; i++) if (seqs[i] <= seqs[i - 1]) seqs[i] = seqs[i - 1] + 1;
  const row = schedRows().find(x => x.id === movedId), moved = ST.runs.find(r => r.id === movedId);
  await Promise.all(runs.map((r, i) => {
    const d = r.seq !== seqs[i] ? {seq: seqs[i]} : {};
    if (r.id === movedId) { d.pinOrder = true; if (!moved.judgesPinned && row?.judges?.some(Boolean)) { d.judges = row.judges; d.judgesPinned = true; } }
    return Object.keys(d).length ? db.set(`contests/${ST.cid}/runs/${r.id}`, d) : null;
  }));
  ST.drawn = null; draw(ST.tab);
}
function moveRun(id, targetId, after) {
  const rows = schedRows(), r = rows.find(x => x.id === id), tg = rows.find(x => x.id === targetId); if (!r || !tg || r.id === tg.id) return;
  const L = rows.filter(x => x.courseId === r.courseId && x.state === 'waiting' && x.id !== id);
  let i = tg.courseId === r.courseId ? L.findIndex(x => x.id === tg.id) + (after ? 1 : 0) : L.findIndex(x => after ? x.start > tg.start : x.start >= tg.start);
  if (i < 0) i = L.length; L.splice(i, 0, r);
  return reorderCourse(L, id);
}
function nudgeRun(id, d) {
  const rows = schedRows(), r = rows.find(x => x.id === id); if (!r) return;
  const L = rows.filter(x => x.courseId === r.courseId && x.state === 'waiting'), i = L.indexOf(r), j = i + d;
  if (j < 0 || j >= L.length) return;
  [L[i], L[j]] = [L[j], L[i]]; return reorderCourse(L, id);
}
async function pinJudge(rid, s, uid) {
  const run = ST.runs.find(x => x.id === rid); if (!run) return;
  if (uid) { const who = personName(run.uid); if (samePerson(uid, run.uid)) return toast(`${shortName(personName(uid))} can’t judge their own run.`); if (sameFamily(personName(uid), who)) return toast(`${shortName(personName(uid))} can’t judge ${run.display}: same family.`); }
  const arr = Array.from({length: TWO() ? 2 : 1}, (_, k) => (run.judgesPinned ? (run.judges || [])[k] : null) || null);
  arr[s] = uid || null;
  if (uid && arr.filter(x => x === uid).length > 1) arr[1 - s] = null;   // one judge can't hold both seats
  await db.set(`contests/${ST.cid}/runs/${rid}`, {judges: arr, judgesPinned: arr.some(Boolean)});
}
// Drag a run by its handle (works with a finger or a mouse).
document.addEventListener('pointerdown', e => {
  const h = e.target.closest?.('[data-drag]'); if (!h || !CAN('order')) return;
  e.preventDefault(); const id = h.dataset.drag, row = h.closest('.srow'); ST.dragging = true; row.classList.add('dragging');
  let target = null, after = false;
  const clear = () => document.querySelectorAll('.srow.dropb,.srow.dropa').forEach(x => x.classList.remove('dropb', 'dropa'));
  const move = ev => {
    clear(); const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.srow[data-r]');
    if (el && el !== row && el.dataset.st === 'waiting') { const b = el.getBoundingClientRect(); after = ev.clientY > b.top + b.height / 2; el.classList.add(after ? 'dropa' : 'dropb'); target = el.dataset.r; } else target = null;
    if (ev.clientY < 70) scrollBy(0, -14); else if (ev.clientY > innerHeight - 70) scrollBy(0, 14);
  };
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); clear(); row.classList.remove('dragging'); ST.dragging = false;
    if (target) moveRun(id, target, after); else draw(ST.tab); };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
// Drag a judge chip onto a run's judge box (mouse; on phones use the list in the box).
document.addEventListener('dragstart', e => { const c = e.target.closest?.('.jchip'); if (c) { e.dataTransfer.setData('text/plain', c.dataset.u); e.dataTransfer.effectAllowed = 'copy'; } });
document.addEventListener('dragover', e => { const s = e.target.closest?.('.sjslot'); if (s) { e.preventDefault(); s.classList.add('over'); } });
document.addEventListener('dragleave', e => { e.target.closest?.('.sjslot')?.classList.remove('over'); });
document.addEventListener('drop', e => { const s = e.target.closest?.('.sjslot'); if (!s) return; e.preventDefault(); s.classList.remove('over'); const u = e.dataTransfer.getData('text/plain'); if (u) pinJudge(s.dataset.r, Number(s.dataset.s), u); });

// ---- home-screen app: everyone on a phone gets a one-time nudge to install it ----
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; installNudge(); });
addEventListener('appinstalled', () => { installEvt = null; const el = $('#inst'); if (el) el.hidden = true; toast('Switchback is on your home screen.'); });
function installNudge() {
  const el = $('#inst'); if (!el) return;
  const phone = isIOS || /Android/i.test(navigator.userAgent), until = Number((() => { try { return localStorage.getItem('sb_inst_snooze'); } catch (e) { return 0; } })() || 0);
  if (!phone || standalone() || !ST.c || !['info', 'live', 'schedule', 'register', 'results'].includes(ST.tab) || Date.now() < until || (!installEvt && !isIOS)) { el.hidden = true; return; }
  if (!el.hidden) return;
  el.innerHTML = `<img src="icon-192.png" alt=""><div class="grow"><b>Add Switchback to your home screen</b><div class="sub">${installEvt ? 'Opens full screen like an app, and lets you get alerts when you\u2019re up.' : 'Tap <b>Share</b> <span aria-hidden="true">\u2191\u20de</span> at the bottom of Safari, then <b>Add to Home Screen</b>. Opening it from there gives you full screen and phone alerts when you\u2019re up.'}</div></div>
    ${installEvt ? '<button class="btn pri sm" data-a="instgo">Install</button>' : ''}<button class="btn sm" data-a="instno" aria-label="Not now">Not now</button>`;
  el.hidden = false;
}
document.addEventListener('click', async e => {
  const t = e.target.closest?.('[data-a=instgo],[data-a=instno]'); if (!t) return;
  if (t.dataset.a === 'instgo' && installEvt) { installEvt.prompt(); const r = await installEvt.userChoice.catch(() => null); installEvt = null; if (r?.outcome !== 'accepted') snooze(3); }
  else snooze(14);
  $('#inst').hidden = true;
  function snooze(days) { try { localStorage.setItem('sb_inst_snooze', String(Date.now() + days * 864e5)); } catch (x) {} }
});

// ---- phone alerts (Web Push) ----
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushOK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
function pushCard() {
  let inner;
  if (!user) inner = 'Sign in to get a phone alert when your run moves or you’re up.';
  else if (!pushOK() && isIOS && !standalone()) inner = '<b>Get alerts on iPhone:</b> tap the Share button, then <b>Add to Home Screen</b>. Open Switchback from your home screen, come back to this tab and tap <b>Turn on phone alerts</b>.';
  else if (!pushOK()) inner = 'This browser can’t show phone alerts. Keep this page open and it will chime instead.';
  else if (Notification.permission === 'denied') inner = 'Alerts are blocked for this site. Allow notifications for it in your phone’s settings, then come back here.';
  else if (ST.pushOn) inner = '✓ Phone alerts are on for this device. <button class="btn sm" data-a="pushtest">Send me a test alert</button> <button class="btn sm" data-a="pushoff">Turn off</button><div id="pushres" class="sub" role="status"></div>';
  else inner = 'Get a phone alert when your run order changes, when you’re 2 runs away, and when you’re up. <button class="btn pri sm" data-a="pushon">Turn on phone alerts</button>';
  return `<div class="card pushcard" id="pushcard">${inner}</div>`;
}
async function pushState() {
  if (!pushOK() || !user) return;
  try { const reg = await navigator.serviceWorker.getRegistration(); const s = await reg?.pushManager.getSubscription(); const on = !!s && Notification.permission === 'granted';
    if (on !== !!ST.pushOn) { ST.pushOn = on; const el = $('#pushcard'); if (el) el.outerHTML = pushCard(); }
    // Organizers' alert addresses carry their email, so sponsor updates can reach them.
    if (on && ST.staffOn && user.email && !ST.pushMailed) { ST.pushMailed = true; db.set(`contests/${ST.cid}/push/${user.uid}`, {email: user.email}, true).catch(() => {}); } } catch (e) {}
}
const b64u = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(b, ch => ch.charCodeAt(0)); };
const hashOf = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
async function pushOn() {
  try {
    const perm = await Notification.requestPermission();   // first, while the tap still counts as a tap (Safari)
    if (perm !== 'granted') return toast('Alerts weren’t allowed. You can allow them later in your phone’s settings.');
    const key = DEMO ? '' : (await (await fetch('/api/push/key')).json()).key;
    if (!key) return toast('Phone alerts aren’t set up for this site yet. Ask the organizer.');
    const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64u(key)}), j = sub.toJSON();
    await db.set(`contests/${ST.cid}/push/${user.uid}`, {subs: {[await hashOf(j.endpoint)]: {endpoint: j.endpoint, keys: j.keys, ts: Date.now()}}, ...(user.email ? {email: user.email} : {})}, true);
    ST.pushOn = true; toast('Phone alerts are on. You’ll get one when your run moves or you’re up.');
  } catch (e) { toast('Couldn’t turn on alerts: ' + (e.message || e)); }
  const el = $('#pushcard'); if (el) el.outerHTML = pushCard();
}
// Sends a real alert to this person's own devices and says what happened, so everyone can check their phone in seconds.
async function pushTest() {
  const out = $('#pushres'), say = h => { if (out) out.innerHTML = h; };
  if (DEMO) return say('Demo mode can\u2019t send real alerts.');
  say('Sending\u2026');
  try {
    const r = await fetch('/api/push/test', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: ST.cid, idToken: await db.idToken()})}), j = await r.json();
    if (!r.ok && !j.results) return say('Not sent: ' + esc(j.error || 'error ' + r.status));
    const why = s => s >= 200 && s < 300 ? 'sent' : s === 404 || s === 410 ? 'this device\u2019s alert address expired: tap Turn off, then turn alerts on again' : s === 403 || s === 401 ? 'the alert service refused the site\u2019s key (keys changed?): tap Turn off, then turn alerts on again' : s === -1 ? 'couldn\u2019t reach the alert service' : 'refused (' + s + ')';
    const svc = h => /apple/.test(h) ? 'Apple' : /google|fcm/.test(h) ? 'Google (Android/Chrome)' : /mozilla/.test(h) ? 'Firefox' : /windows|notify/.test(h) ? 'Microsoft' : h;
    blog(`test alert: ${j.sent}/${(j.results || []).length} sent`);
    say((j.sent ? '<b>Sent.</b> It should show up in a few seconds (if it doesn\u2019t pop up while Switchback is open, lock the phone or switch apps and try again).' : '<b>Not delivered.</b>') +
      `<br>${(j.results || []).map(x => `${esc(svc(x.service))}: ${esc(why(x.status))}`).join('<br>')}`);
  } catch (e) { say('Not sent: ' + esc(e.message || String(e))); }
}
async function pushOff() {
  try { const reg = await navigator.serviceWorker.getRegistration(), s = await reg?.pushManager.getSubscription();
    if (s) { await db.set(`contests/${ST.cid}/push/${user.uid}`, {subs: {[await hashOf(s.endpoint)]: null}}, true); await s.unsubscribe(); } } catch (e) {}
  ST.pushOn = false; const el = $('#pushcard'); if (el) el.outerHTML = pushCard();
}

// ---------- live (public) ----------
function live() {
  const c = ST.c, {q} = queueNow(), cls = id => (c.classes.find(k => k.id === id) || {}).name || '';
  paint($('#tabbody'), myCard() + `<p class="sub">Updates automatically. Use <a href="#/c/${ST.cid}/live" data-a="bigscreen">big screen mode</a> on a TV.</p>` + c.courses.map(co => { const o = q.courses[co.id];
    return `<div class="course"><h3>${esc(co.name)}</h3><div class="sub">Running now</div><div class="now">${o.running ? esc(o.running.display) : '—'}</div><div class="sub">${o.running ? esc(cls(o.running.classId)) : ''}</div>
    ${o.called ? `<div class="sub" style="margin-top:8px">At the line</div><div class="now" style="font-size:20px">${esc(dn(o.called))}</div>` : ''}
    <div class="sub" style="margin-top:8px">On deck</div>${o.onDeck.map(r => `<div class="deck"><b>${esc(dn(r))}</b> <span class="sub">${esc(cls(r.classId))}</span></div>`).join('') || '<div class="muted">—</div>'}</div>`; }).join('')
    + '<h2>Leaderboard</h2>' + boardHTML());
}
function results() { const sid = contestSeasonId(ST.c), xs = seriesById(contestSeriesId(ST.c))?.series;
  paint($('#tabbody'), (ST.c.compId ? `<p class="row wrap">${xs ? `<a class="btn sm" href="#/k/${ST.c.compId}/s/${sid}/${xs.id}">${esc(xs.name)} standings \u2192</a>` : ''}<a class="btn sm" href="#/k/${ST.c.compId}${sid ? '/s/' + sid : ''}">${esc(seasonById(sid)?.name || 'Season')} standings \u2192</a></p>` : '') + resultsExtras() + `<div class="row exrow"><span class="sub grow">Lowest score wins. Ties are broken by the faster time.</span>${ST.scores.some(s => s.status === 'final') ? '<button class="btn sm" data-a="excopy">Copy as text</button><button class="btn sm" data-a="excsv">Download CSV</button>' : ''}</div>` + boardHTML()); }
// ---------- my runs (signed-in racer) ----------
const ord = n => { const x = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (x[(v - 20) % 10] || x[v] || x[0]); };
function myRuns() {
  if (!user || !ST.c) return [];
  const c = ST.c, {q, runs} = queueNow(), mine = runs.filter(r => isMe(r.uid));
  const course = id => (c.courses || []).find(x => x.id === id)?.name || 'the course', cls = id => (c.classes || []).find(k => k.id === id)?.name || '';
  return mine.map(r => {
    const o = q.courses[r.courseId] || {onDeck: [], line: []}, deck = o.onDeck.findIndex(x => x.id === r.id), pos = (o.line || []).findIndex(x => x.id === r.id);
    let lvl = 0, text;
    if (r.state === 'running') { lvl = 4; text = `Running now on ${course(r.courseId)}. Good luck!`; }
    else if (r.state === 'called') { lvl = 3; text = `You\u2019re up! Go to ${course(r.courseId)} now.`; }
    else if (deck >= 0) { lvl = 2; text = deck === 0 ? `On deck: you\u2019re next on ${course(r.courseId)}. Head to the start.` : `On deck on ${course(r.courseId)} (${deck + 1} away). Get your rig ready.`; }
    else if (r.state === 'done') { const sc = ST.scores.find(s => s.id === r.id && s.status === 'final'), rk = sc && rankClass(ST.scores.filter(s => s.classId === r.classId)).find(x => x.id === r.id);
      text = sc ? `Done: ${sc.total} pts, ${fmtTime(sc.timeMs)}${rk ? ` \u00b7 ${ord(rk.rank)} place so far` : ''}` : 'Done. Waiting for the score.'; }
    else if (!r.present) text = 'Check in at the front table first.';
    else if (!r.tech) text = 'Get your tech inspection done to join the schedule.';
    else if (pos < 0 && !r.paid) text = 'Pay your entry fee at the check-in table to join the schedule.';
    else if (pos >= 0) { lvl = 1; text = `In line on ${course(r.courseId)}: ${pos + 1}${pos ? ` (${pos} ahead of you)` : ''}.`; }
    else text = 'Waiting to be placed in line.';
    const me = ST.mine, lab = me ? slotLabel(me, r.classId, r.k || 0) : '';
    return {r, lvl, text, cls: cls(r.classId), driver: me && lab !== me.name ? lab : r.k > 0 ? `Driver ${r.k + 1}` : ''};
  });
}
// ---------- pre-event device check ----------
// One screen that checks a judge phone or the TV before the first run, and reports to Run control.
const CHK = {};
function checkTab() {
  const body = $('#tabbody'), row = (k, label, help) => { const r = CHK[k]; return `<div class="chk ${r ? (r.ok ? 'ok' : r.warn ? 'warn' : 'bad') : ''}"><b>${r ? (r.ok ? '\u2713' : r.warn ? '!' : '\u2715') : '\u2022'}</b><div class="grow"><div><b>${label}</b></div><div class="sub">${r ? esc(r.msg) : help}</div></div></div>`; };
  const all = ['version', 'net', 'clock', 'wake', 'sound'], done = all.every(k => CHK[k]), ready = done && all.every(k => CHK[k].ok || CHK[k].warn);
  paint(body, `<div class="card"><h2>Device check</h2><p class="sub">Run this on every judge phone and the TV before the first run.</p>
    ${row('version', 'Newest version', 'Is this the latest Switchback?')}${row('net', 'Connection', 'Online, and how fast the database answers')}${row('clock', 'Clock', 'Matches the server, so both judges\u2019 timers agree')}
    ${row('wake', 'Screen stays awake', 'The screen won\u2019t dim or lock during runs')}${row('sound', 'Sound', 'Loud enough to hear the countdown')}
    ${CHK.sound?.ask ? '<div class="note">Did you hear the countdown clearly? <button class="btn sm pri" data-a="chkheard" data-v="1">Yes</button> <button class="btn sm" data-a="chkheard" data-v="0">No</button></div>' : ''}
    ${row('alerts', 'Phone alerts (optional)', 'Only needed for drivers')}${row('home', 'Home-screen app (optional)', 'Full screen on iPhone')}
    <p><button class="btn pri big" data-a="chkrun">${done ? 'Check again' : 'Start the check'}</button></p>
    ${done ? (ready ? '<div class="good"><h3>\u2713 Ready for the event</h3></div>' : '<div class="note"><b>Fix the items marked \u2715, then check again.</b></div>') : ''}</div>`);
}
async function runChecks() {
  for (const k in CHK) delete CHK[k]; checkTab();
  // 1. version
  try { const t = await (await fetch('build.js?v=' + Date.now(), {cache: 'no-store'})).text(), m = /BUILD = '([^']+)'/.exec(t); CHK.version = m?.[1] === BUILD ? {ok: true, msg: 'Up to date (' + BUILD + ')'} : {ok: false, msg: 'A newer version is out: reload the page'}; } catch (e) { CHK.version = {ok: false, msg: 'Couldn\u2019t check: ' + e.message}; }
  checkTab();
  // 2-3. connection and clock (one server round trip does both)
  if (!navigator.onLine) { CHK.net = {ok: false, msg: 'Offline. Connect to Wi-Fi or turn on mobile data.'}; CHK.clock = {ok: false, msg: 'Needs a connection'}; }
  else { const t0 = performance.now(); await syncClock(); const ms = Math.round(performance.now() - t0);
    CHK.net = CLOCK_RTT != null ? (CLOCK_RTT < 800 ? {ok: true, msg: `Online \u00b7 database answers in ${CLOCK_RTT} ms`} : {warn: true, msg: `Slow (${CLOCK_RTT} ms). Move closer to Wi-Fi or use mobile data.`}) : {ok: false, msg: `Couldn\u2019t reach the database (${ms} ms)`};
    CHK.clock = CLOCK_RTT != null && CLOCK_RTT < 1500 ? {ok: true, msg: `Matches the server (adjusted ${Math.abs(Math.round(OFFSET))} ms ${OFFSET >= 0 ? 'behind' : 'ahead'})`} : {ok: false, msg: 'Couldn\u2019t match the server clock. Check the connection and try again.'}; }
  checkTab();
  // 4. wake lock
  await wake(true); CHK.wake = wl ? {ok: true, msg: 'Will stay on while Switchback is open'} : ('wakeLock' in navigator ? {ok: false, msg: 'Not allowed. In Settings, set Auto-Lock to Never during the event.'} : {warn: true, msg: 'This browser can\u2019t keep the screen on. Set Auto-Lock to Never in Settings.'});
  // 5. sound (needs the tap that started this)
  unlockAudio(); const a = audio(); if (!a) CHK.sound = {ok: false, msg: 'This browser can\u2019t play sound'};
  else { for (let n = 0; n < 3; n++) beepLow(n); beepHigh(3); CHK.sound = {ask: true, warn: true, msg: 'Playing 3, 2, 1, GO\u2026 turn the volume all the way up and the ring/silent switch off'}; }
  // 6-7. optional
  CHK.alerts = !('Notification' in window) ? {warn: true, msg: 'Not available here'} : Notification.permission === 'granted' ? {ok: true, msg: 'Allowed'} : {warn: true, msg: 'Not turned on (drivers do this on the Schedule tab)'};
  CHK.home = standalone() ? {ok: true, msg: 'Opened from the home screen'} : {warn: true, msg: isIOS ? 'Share \u2192 Add to Home Screen gives full screen' : 'Running in the browser'};
  checkTab(); saveCheck();
}
function saveCheck() {
  if (!user || !ST.cid) return;
  const items = Object.fromEntries(Object.entries(CHK).map(([k, v]) => [k, v.ok ? 'ok' : v.warn ? 'warn' : 'bad']));
  const ok = ['version', 'net', 'clock', 'wake', 'sound'].every(k => CHK[k] && (CHK[k].ok || (CHK[k].warn && !CHK[k].ask)));
  const dev = (isIOS ? 'iPhone/iPad' : /Android/.test(navigator.userAgent) ? 'Android' : /Mac/.test(navigator.userAgent) ? 'Mac' : /Windows/.test(navigator.userAgent) ? 'Windows' : 'Device') + (standalone() ? ' app' : '');
  db.set(`contests/${ST.cid}/checks/${user.uid}_${DEVICE}`, {uid: user.uid, name: jName(), device: dev, ok, items, offsetMs: Math.round(OFFSET), at: Date.now()}, false).catch(() => {});
}
function checksHTML() {
  const today = (ST.checks || []).filter(c => Date.now() - c.at < 16 * 3600e3).sort((a, b) => b.at - a.at); if (!today.length) return '';
  return `<details class="card"><summary><b>Device checks</b> <span class="sub">${today.filter(c => c.ok).length} of ${today.length} ready</span></summary>${today.map(c => `<div class="deck row"><span>${c.ok ? '\u2705' : '\u26a0\ufe0f'}</span><div class="grow">${esc(c.name)} <span class="sub">${esc(c.device)} \u00b7 ${new Date(c.at).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})}</span></div><span class="sub">${Object.entries(c.items || {}).filter(([, v]) => v === 'bad').map(([k]) => k).join(', ')}</span></div>`).join('')}</details>`;
}

// ---------- practice runs ----------
// A pretend driver, run entirely on this phone: countdown, timer, scoring, finish and signature. Nothing is saved.
let P = null, ptmr = null;
function practiceTab() {
  const c = ST.c, body = $('#tabbody'), btns = c.scoreButtons || [], lim = (c.timeLimitSec || 480) * 1000;
  clearInterval(ptmr); body.classList.add('judgev');
  if (!P) P = {phase: 'ready', counts: {}, classId: c.classes?.[0]?.id || '', timedOut: false};
  const t = calcTotal({...rulesOf(), buttons: btns, counts: P.counts, timedOut: P.timedOut, pointOut: false});
  const el = () => P.phase === 'running' ? now() - P.start : P.phase === 'done' ? P.stop - P.start : 0;
  const head = `<div class="note practice"><b>Practice run</b>: nothing is saved. <button class="btn sm" data-a="pexit">Leave practice</button></div>`;
  if (P.phase === 'ready') body.innerHTML = head + `<div class="card"><h2>Practice Driver</h2><label class="f">Class</label><select id="pcls">${(c.classes || []).map(k => `<option value="${k.id}" ${k.id === P.classId ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select>
    <p class="sub">Try the whole run: start, count with the buttons, stop the clock, then have someone sign.</p><button class="btn pri big" data-a="pstart">Start run and timer</button></div>`;
  else if (P.phase === 'countdown') { body.innerHTML = head + `<div class="cdown"><div class="cdn" id="pcd">3</div><p>Get ready\u2026</p></div>`;
    ptmr = setInterval(() => { const left = P.go - now(); if (left <= 0) { P.phase = 'running'; P.start = P.go; practiceTab(); return; } const g = $('#pcd'); if (g) g.textContent = Math.ceil(left / 1000); }, 50); }
  else if (P.phase === 'running' || P.phase === 'done') {
    body.innerHTML = head + `<div class="card"><div class="row"><b class="grow">Practice Driver</b><span class="sub">${esc((c.classes.find(k => k.id === P.classId) || {}).name || '')}</span></div>
      <div class="jtimer" id="ptime">${fmtTime(el())}</div><div class="jtotal">${t.total} pts</div>
      ${btns.map(b => `<div class="row" style="justify-content:space-between;padding:8px 0;border-top:1px dashed var(--line)"><div class="grow"><b>${esc(b.label)}</b><div class="sub">${b.pts >= 0 ? '+' : ''}${b.pts} per tap</div></div><span class="step"><button class="jb" data-a="pm" data-b="${b.id}" ${P.phase === 'done' ? 'disabled' : ''}>\u2212</button><b style="font:800 32px var(--head);min-width:34px;text-align:center">${P.counts[b.id] || 0}</b><button class="jb" data-a="pp" data-b="${b.id}" ${P.phase === 'done' ? 'disabled' : ''}>+</button></span></div>`).join('')}
      ${P.phase === 'running' ? `<label class="f"><input type="checkbox" id="pto" ${P.timedOut ? 'checked' : ''}> Timed out</label><button class="btn pri big" data-a="pstop">Stop clock</button>`
        : `<div class="good"><h3>${t.total} pts \u00b7 ${fmtTime(P.stop - P.start)}</h3><p>Now the driver signs:</p></div><canvas id="sigpad" class="sigpad"></canvas>
           <div class="row"><button class="btn" data-a="pclear">Clear</button><button class="btn pri" data-a="pagain">Practice again</button></div>`}</div>`;
    if (P.phase === 'done') sigPad($('#sigpad'));
    if (P.phase === 'running') ptmr = setInterval(() => { const g = $('#ptime'), e = el(); if (g) g.textContent = fmtTime(e); if (e >= lim && !P.timedOut) { P.timedOut = true; buzzerEnd(); practiceTab(); } }, 100);
  }
}
function practiceClick(a, t) {
  if (!P) return false;
  if (a === 'pstart') { P.classId = $('#pcls')?.value || P.classId; unlockAudio(); P.phase = 'countdown'; P.go = now() + 3000; for (let n = 0; n < 3; n++) beepLow(n); beepHigh(3); practiceTab(); return true; }
  if (a === 'pp' || a === 'pm') { const b = t.dataset.b; P.counts[b] = Math.max(0, (P.counts[b] || 0) + (a === 'pp' ? 1 : -1)); clink(0, a === 'pm'); practiceTab(); return true; }
  if (a === 'pstop') { P.timedOut = !!$('#pto')?.checked || P.timedOut; P.stop = now(); P.phase = 'done'; practiceTab(); return true; }
  if (a === 'pclear') { practiceTab(); return true; }
  if (a === 'pagain') { P = null; practiceTab(); return true; }
  if (a === 'pexit') { P = null; clearInterval(ptmr); location.hash = `#/c/${ST.cid}/judge`; return true; }
  return false;
}

// ---------- QR check-in ----------
// Each registrant's code is a link: /#/c/<event>/ck/<their id>. An organizer who scans it (in the app, or with the
// phone's camera app, which opens the link) checks that person in. Anyone else opening it just sees the event.
const ckLink = uid => `${location.origin}/#/c/${ST.cid}/ck/${uid}`;
function ckCodeHTML(uid) { return `<div class="qrbox">${qrSVG(ckLink(uid), {px: 5})}<div class="sub">Show this at the check-in table</div></div>`; }
async function ckTab() {
  const body = $('#tabbody'), id = location.hash.split('/')[4] || '';
  if (!CAN('present')) { paint(body, user && id === user.uid ? `<div class="card center"><h2>Your check-in code</h2>${ckCodeHTML(user.uid)}</div>` : '<div class="card">This is a check-in code. Show it at the check-in table.</div>'); return; }
  if (!ST.loaded.entries) { paint(body, '<div class="card">Loading\u2026</div>'); return; }
  const e = entryById(id);
  if (!e) { paint(body, '<div class="card"><h2>Code not recognized</h2><p>This code isn\u2019t for someone registered at this event.</p></div>'); return; }
  if (ST.ckDone !== e.id) { ST.ckDone = e.id; if (!e.present) await setPresent(e); }
  const ee = entryById(id) || e, ss = slotsFor(ee), owe = ss.filter(s => !s.free && !s.run.paid).reduce((x, s) => x + s.fee, 0), tech = ss.filter(s => !s.run.tech).length;
  paint(body, `<div class="card ckok"><div class="big">\u2713</div><h2>${esc(ee.name)} is checked in</h2>
    <p>${ss.length} run${ss.length === 1 ? '' : 's'}${owe ? ` \u00b7 <b>owes $${owe}</b>` : ' \u00b7 paid'}${tech ? ` \u00b7 <b>${tech} need${tech === 1 ? 's' : ''} tech</b>` : ' \u00b7 teched'}</p>
    <div class="row"><a class="btn pri" href="#/c/${ST.cid}/checkin" data-a="ckopen" data-id="${ee.id}">Open in Check-in</a><button class="btn" data-a="ckscan">Scan the next code</button></div></div>`);
}
let scanStream = null;
async function ckScan() {
  if (!('BarcodeDetector' in window)) return toast('This browser can\u2019t scan codes. Use the phone\u2019s Camera app: point it at the code and tap the link. It opens Switchback and checks them in.', null, 9000);
  const ov = document.createElement('div'); ov.className = 'scanov'; ov.innerHTML = '<video playsinline muted></video><div class="scanbox"></div><p>Point at a check-in code</p><button class="btn" data-a="ckscanx">Close</button>'; document.body.appendChild(ov);
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}}); const v = ov.querySelector('video'); v.srcObject = scanStream; await v.play();
    const det = new BarcodeDetector({formats: ['qr_code']});
    const tick = async () => { if (!scanStream) return; try { const r = await det.detect(v), m = r.map(x => /#\/c\/([\w-]+)\/ck\/([\w-]+)/.exec(x.rawValue)).find(Boolean);
      if (m) { ckScanStop(); if (m[1] !== ST.cid) return toast('That code is for a different event.'); dingDong(); location.hash = `#/c/${m[1]}/ck/${m[2]}`; return; } } catch (e) {} requestAnimationFrame(tick); };
    tick();
  } catch (e) { ckScanStop(); toast('Couldn\u2019t open the camera: ' + e.message); }
}
function ckScanStop() { scanStream?.getTracks().forEach(t => t.stop()); scanStream = null; document.querySelector('.scanov')?.remove(); }
function myCard() {
  const m = myRuns(); if (!m.length) return '';
  return `<div class="card mine ${m.some(x => x.lvl >= 2) ? 'hot' : ''}"><h3>Your runs</h3>${m.map(x => `<div class="mrow lv${x.lvl}"><b>${esc(x.cls)}${x.driver ? ` <span class="sub">${x.driver}</span>` : ''}</b><span>${esc(x.text)}${x.r.state === 'called' ? noShowTimer(x.r) : ''}</span></div>`).join('')}
  ${'Notification' in window || navigator.vibrate ? '<p class="sub">Keep this page open: your phone will beep when you\u2019re on deck.</p>' : ''}</div>`;
}
function myAlerts() {
  if (!user || !ST.c || !ST.loaded?.runs) return;
  const now = {}; myRuns().forEach(x => { now[x.r.id] = x; });
  if (ST.myPrev) Object.values(now).forEach(x => {
    const was = ST.myPrev[x.r.id] || 0;
    if (x.lvl > was && x.lvl >= 2 && x.lvl <= 3) {
      if (x.lvl === 3) dingDong(); else onDeckChime();
      try { navigator.vibrate?.(x.lvl === 3 ? [300, 120, 300, 120, 300] : [200, 100, 200]); } catch (e) {}
      toast(`${x.cls}: ${x.text}`, null, 12000);
    }
  });
  ST.myPrev = Object.fromEntries(Object.values(now).map(x => [x.r.id, x.lvl]));
}

// ---------- contest-day dashboard (admin) ----------
// After-event numbers (they fill in as the day goes): pace per course, waits, judges' work, busiest hour.
function numbersHTML(runs) {
  const nameOf = u => (ST.entries || []).find(e => e.id === u)?.name || (ST.unlocked || []).find(j => j.id === u)?.name || '';
  const s = eventStats({runs, scores: ST.scores || [], courses: ST.c.courses || [], nameOf, audit: ST.audit || [], disputes: ST.disputes || []});
  if (!s.runs) return '';
  const m = ms => ms == null ? '\u2013' : ms < 60e3 ? Math.round(ms / 1e3) + 's' : (ms / 60e3).toFixed(1) + ' min';
  const hm = ms => `${Math.floor(ms / 3600e3)}h ${Math.round(ms % 3600e3 / 60e3)}m`, clock = t => new Date(t).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  const maxH = Math.max(...s.perHour.map(h => h.runs));
  return `<h2>${s.waiting ? 'Event numbers so far' : 'After-event numbers'}</h2>
  <div class="dgrid">
    <div class="dtile"><b>${hm(s.lengthMs)}</b><span>first call to last finish</span><i>${clock(s.start)} \u2013 ${clock(s.end)}</i></div>
    <div class="dtile"><b>${s.runs}</b><span>runs by ${s.drivers} drivers</span><i>${s.timeouts} timed out \u00b7 ${s.pointOuts} pointed out</i></div>
    <div class="dtile"><b>${m(s.avgWaitMs)}</b><span>average wait in line</span><i>longest ${m(s.maxWaitMs)}</i></div>
    <div class="dtile"><b>${s.disagreed}</b><span>judge disagreements</span><i>${s.edits} score edits \u00b7 ${s.disputes} disputes${s.openDisputes ? ` (${s.openDisputes} open)` : ''}</i></div>
  </div>
  <div class="card"><table class="ntab"><tr><th>Course</th><th>Runs</th><th>Avg drive</th><th>Avg call\u2192done</th><th>Call to call</th><th>Idle</th></tr>
    ${s.courses.map(c => `<tr><td>${esc(c.name)}</td><td>${c.runs}</td><td>${m(c.avgDriveMs)}</td><td>${m(c.avgTurnMs)}</td><td>${m(c.medianCycleMs)}</td><td>${m(c.idleMs)}${c.longGaps ? ` <span class="sub">(${c.longGaps} gap${c.longGaps > 1 ? 's' : ''} over 5 min)</span>` : ''}</td></tr>`).join('')}</table></div>
  ${s.judges.length ? `<div class="card"><table class="ntab"><tr><th>Judge</th><th>Runs</th><th>Per hour</th></tr>${s.judges.map(j => `<tr><td>${esc(j.name)}</td><td>${j.runs}</td><td>${j.perHour ? j.perHour.toFixed(1) : '\u2013'}</td></tr>`).join('')}</table></div>` : ''}
  <div class="card"><b>Runs per hour</b>${s.busiestHour ? ` <span class="sub">\u00b7 busiest: ${clock(s.busiestHour.hour)} (${s.busiestHour.runs} runs)</span>` : ''}
    <div class="hbars">${s.perHour.map(h => `<div class="hb"><i style="height:${Math.round(100 * h.runs / maxH)}%"></i><span>${h.runs}</span><small>${new Date(h.hour).toLocaleTimeString([], {hour: 'numeric'})}</small></div>`).join('')}</div></div>`;
}
// Plan size check for organizers: a warning from 80% of the plan's drivers per event. Never blocks anyone.
function planNote() {
  if (!STAFF() || !ST.plan) return '';
  const lim = Number(limitsOf(ST.plan, ST.tiers).drivers) || 0; if (!lim) return '';
  const u = eventUsage(ST.entries || []), lv = usageLevel(u.drivers, lim);
  return lv.level === 'ok' ? '' : `<div class="note"><b>${u.drivers} of ${lim} drivers</b> on this competition\u2019s plan${lv.level === 'over' ? ': over the limit' : ` (${lv.pct}%)`}. Registration stays open; the plan can be changed afterwards.</div>`;
}
// Who did what, newest first (organizers only).
function activityCard() {
  const l = ST.activity || []; if (!STAFF()) return '';
  const when = t => new Date(t).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  return `<details class="card" ${ST.actOpen ? 'open' : ''} data-a="actopen"><summary><b>Activity</b> <span class="sub">${l.length ? `${l.length} action${l.length > 1 ? 's' : ''} by the team` : 'Nothing yet'}</span></summary>
    ${l.slice(0, 100).map(x => `<div class="deck row"><span class="sub" style="min-width:64px">${when(x.at)}</span><div class="grow"><b>${esc(x.byName || '')}</b> ${esc(x.what)}</div></div>`).join('')}</details>`;
}
function dash() {
  const c = ST.c, {q, runs} = queueNow(), es = ST.entries;
  let owed = 0, coll = 0, freeN = 0, freeVal = 0, slots = 0;
  es.forEach(e => { let o = 0, c = 0; slotsFor(e).forEach(s => { slots++; if (s.free) { freeN++; freeVal += s.fee; } else { o += s.fee; if (s.run.paid) c += s.fee; } }); owed += o; coll += collectedOf(e, o, c); });
  const here = es.filter(e => e.present), owesN = es.filter(e => slotsFor(e).some(s => !s.free && !s.run.paid)).length;
  const techN = here.filter(e => slotsFor(e).some(s => !s.run.tech)).length, away = es.length - here.length;
  const done = runs.filter(r => r.state === 'done').length, liveRuns = runs.filter(r => r.present !== false);
  const vols = es.filter(e => e.present && e.judge && e.judge !== 'no').length, onDuty = Object.values(ST.live?.judges || {}).flat().length;
  const tile = (n, l, sub = '', href = '') => `<${href ? `a href="${href}"` : 'div'} class="dtile">${''}<b>${n}</b><span>${l}</span>${sub ? `<i>${sub}</i>` : ''}</${href ? 'a' : 'div'}>`;
  const ck = f => `#/c/${ST.cid}/checkin" data-a="ckgo" data-f="${f}`;
  paint($('#tabbody'), `${planNote()}<div class="dgrid">
    ${tile(`${here.length}/${es.length}`, 'checked in', away ? `${away} not here yet` : 'everyone is here', ck('away'))}
    ${tile('$' + coll, 'collected', `of $${owed} owed${freeN ? ` \u00b7 ${freeN} free ($${freeVal})` : ''}${byMethod(es) ? ' \u00b7 ' + byMethod(es) : ''}`, ck('owes'))}
    ${tile(owesN, owesN === 1 ? 'person owes money' : 'people owe money', owesN ? '$' + (owed - coll) + ' outstanding' : 'all paid up', ck('owes'))}
    ${tile(techN, 'here, need tech', techN ? 'tap to see who' : 'all teched', ck('tech'))}
    ${tile(`${done}/${liveRuns.length}`, 'runs done', liveRuns.length ? Math.round(100 * done / liveRuns.length) + '% complete' : '', `#/c/${ST.cid}/run`)}
    ${tile(`${onDuty}`, 'judges on duty', `${vols} volunteer${vols === 1 ? '' : 's'} here`, `#/c/${ST.cid}/run`)}
  </div>
  ${q.alerts.length ? `<div class="note"><b>${q.alerts.length} judge relief alert${q.alerts.length > 1 ? 's' : ''}.</b> <a href="#/c/${ST.cid}/run">Open Run control</a></div>` : ''}
  ${activityCard()}<h2>Courses</h2>${(c.courses || []).map(co => { const o = q.courses[co.id];
    return `<div class="card drow"><b>${esc(co.name)}</b><span>${o.running ? 'Running: ' + esc(o.running.display) : o.called ? 'At the line: ' + esc(o.called.display) : '<span class="muted">Idle</span>'}</span><span class="sub">${o.waitingCount} waiting</span></div>`; }).join('')}
  <h2>Classes</h2>${(c.classes || []).map(k => { const rs = liveRuns.filter(r => r.classId === k.id), d = rs.filter(r => r.state === 'done').length, pct = rs.length ? Math.round(100 * d / rs.length) : 0;
    return `<div class="card dcls"><div class="row"><b class="grow">${esc(k.name)}</b><span class="sub">${d}/${rs.length} done</span></div><div class="bar"><i style="width:${pct}%"></i></div></div>`; }).join('') || '<p class="muted">No classes yet.</p>'}
  <p class="sub">Updates live. Tap a box to jump to that list.</p>` + numbersHTML(runs));
}

// ---------- export results ----------
function exportRows() {
  const full = rid => { const r = ST.runs.find(x => x.id === rid), e = r && ST.entries.find(x => x.id === r.uid); return CAN('contacts') && e && (r.kid == null || r.kid === '') && e.adult ? e.name : ''; };
  return (ST.c.classes || []).flatMap(k => rankClass(ST.scores.filter(s => s.classId === k.id)).map(r => ({cls: k.name, rank: r.rank, name: r.display, full: full(r.runId || r.id), pts: r.total, time: fmtTime(r.timeMs), out: r.pointOut ? 'yes' : '', timeout: r.timedOut ? 'yes' : ''})));
}
function exportCSV() {
  const q = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  const rows = exportRows(), adm = CAN('contacts');
  const head = ['Class', 'Place', 'Driver', ...(adm ? ['Full name (registrant)'] : []), 'Points', 'Time', 'Point out', 'Ran out of time'];
  const csv = [head, ...rows.map(r => [r.cls, r.rank, r.name, ...(adm ? [r.full] : []), r.pts, r.time, r.out, r.timeout])].map(l => l.map(q).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], {type: 'text/csv'}));
  a.download = (ST.c.name || 'results').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') + '-results.csv'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function exportText() {
  const by = {}; exportRows().forEach(r => (by[r.cls] = by[r.cls] || []).push(r));
  const medal = n => ['\ud83e\udd47', '\ud83e\udd48', '\ud83e\udd49'][n - 1] || n + '.';
  const txt = `\ud83c\udfc6 ${ST.c.name} results${dateStr(ST.c) ? ' (' + dateStr(ST.c).replace(/&amp;/g, '&') + ')' : ''}\n` + Object.entries(by).map(([k, rs]) => `\n${k}\n` + rs.map(r => `${medal(r.rank)} ${r.name}: ${r.pts} pts, ${r.time}${r.out ? ' (point out)' : ''}`).join('\n')).join('\n') + '\n\nLowest score wins; ties go to the faster time.';
  try { await navigator.clipboard.writeText(txt); toast('Results copied. Paste them into a post.'); }
  catch (e) { const w = document.createElement('textarea'); w.value = txt; document.body.appendChild(w); w.select(); try { document.execCommand('copy'); toast('Results copied.'); } catch (x) { toast('Could not copy. Use Download CSV instead.'); } w.remove(); }
}
// Results wrap-up: organizers email everyone their results; drivers get a picture of their result to share.
function resultsExtras() {
  const fin = ST.scores.filter(s => s.status === 'final'); if (!fin.length) return '';
  const staff = STAFF() ? `<div class="card"><b>Wrap-up</b> <span class="sub">${ST.live?.resultsMailedAt ? 'Results emailed ' + new Date(ST.live.resultsMailedAt).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) : 'Email every driver their runs, scores and placing, with the podiums.'}</span>
    <div class="row"><button class="btn sm" data-a="resmail" data-test="1">Send me a sample</button><button class="btn sm pri" data-a="resmail">Email everyone their results</button></div><div id="resmsg" class="sub" role="status"></div></div>` : '';
  const mine = user ? ST.runs.filter(r => isMe(r.uid) && fin.some(s => (s.runId || s.id) === r.id)) : [];
  const drv = mine.length ? `<div class="card"><b>Your results</b>${mine.map(r => { const k = ST.c.classes.find(x => x.id === r.classId) || {}, me = rankClass(fin.filter(s => s.classId === r.classId)).find(s => (s.runId || s.id) === r.id);
    return `<div class="deck row"><div class="grow">${esc(k.name)} <span class="sub">${esc(dn(r))}</span></div><span>${me ? `<b>${ordn(me.rank)}</b> \u00b7 ${me.total} pts` : ''}</span><button class="btn sm" data-a="shareres" data-r="${r.id}">Share</button></div>`; }).join('')}</div>` : '';
  return staff + drv;
}
const ordn = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
// A 1080x1350 picture of one result, shared with the phone's share sheet (or downloaded).
async function shareResult(rid) {
  const c = ST.c, r = ST.runs.find(x => x.id === rid), fin = ST.scores.filter(s => s.status === 'final'), k = c.classes.find(x => x.id === r?.classId) || {};
  const me = rankClass(fin.filter(s => s.classId === r.classId)).find(s => (s.runId || s.id) === rid); if (!me) return;
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350; const g = cv.getContext('2d'), css = getComputedStyle(document.documentElement);
  const bg = css.getPropertyValue('--bg').trim() || '#efe6d2', ink = css.getPropertyValue('--ink').trim() || '#1b1612', acc = css.getPropertyValue('--acc').trim() || '#44d62c';
  g.fillStyle = bg; g.fillRect(0, 0, 1080, 1350); g.fillStyle = acc; g.fillRect(0, 0, 1080, 26); g.fillRect(0, 1324, 1080, 26);
  const img = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  const logo = await img(c.theme === 'rumble' ? 'mrr/logo-full.jpg' : 'icon-512.png');
  if (logo) { const h = 300, w = logo.width * h / logo.height; g.drawImage(logo, (1080 - w) / 2, 80, w, h); }
  g.fillStyle = ink; g.textAlign = 'center';
  const fit = (t, size, y, weight = 800) => { let s = size; do { g.font = `${weight} ${s}px system-ui, sans-serif`; s -= 4; } while (g.measureText(t).width > 960 && s > 20); g.fillText(t, 540, y); };
  fit(c.name, 56, 470); g.globalAlpha = .7; fit(k.name || '', 44, 540, 600); g.globalAlpha = 1;
  g.fillStyle = acc; g.font = '900 260px system-ui, sans-serif'; g.fillText(ordn(me.rank), 540, 820);
  g.fillStyle = ink; fit(`of ${rankClass(fin.filter(s => s.classId === r.classId)).length}`, 44, 880, 600);
  fit(dn(r), 72, 1010); fit(`${me.total} pts \u00b7 ${fmtTime(me.timeMs)}`, 60, 1100, 700);
  g.globalAlpha = .6; fit(location.host, 34, 1260, 600); g.globalAlpha = 1;
  const blob = await new Promise(ok => cv.toBlob(ok, 'image/png')), file = new File([blob], `${(k.name || 'result').replace(/[^\w]+/g, '-')}.png`, {type: 'image/png'});
  if (navigator.canShare?.({files: [file]})) { try { await navigator.share({files: [file], title: c.name, text: `${ordn(me.rank)} in ${k.name} at ${c.name}`}); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function podium(rows) {
  const t = rows.slice(0, 3); if (!t.length) return '';
  const order = [t[1], t[0], t[2]], pc = ['p2', 'p1', 'p3'];
  return `<div class="podium">${order.map((r, i) => r ? `<div class="pod ${pc[i]}"><b>${r.rank}</b><div class="nm">${esc(dn(r))}</div><div class="sc">${r.total} pts · ${fmtTime(r.timeMs)}${r.pointOut ? ' · OUT' : ''}</div>${prizeLine(r)}</div>` : '<div></div>').join('')}</div>`;
}
function boardHTML(limit = 99) {
  const c = ST.c, out = (c.classes || []).map(k => {
    const rows = rankClass(ST.scores.filter(s => s.classId === k.id));
    return `<div class="sec">${esc(k.name)}</div>${rows.length ? podium(rows) + (rows.length > 3 ? '<div class="card">' + rows.slice(3, limit).map(r => `<div class="deck row"><b style="width:28px">${r.rank}</b><div class="grow">${esc(dn(r))}${r.pointOut ? ' <span class="pill out">OUT</span>' : ''}${r.timedOut ? ' <span class="pill w">time</span>' : ''}</div><b>${r.total}</b><span class="sub" style="width:64px;text-align:right">${fmtTime(r.timeMs)}</span></div>`).join('') + '</div>' : '') : '<div class="card empty">No scores yet</div>'}`;
  }).join('');
  return out || '<div class="empty">No classes yet.</div>';
}
function tv() {
  if (ST.c?.vote?.state === 'open' && ST.c.vote.qr && ST.c.showShine?.on) {
    const html = voteTvHTML(), tb = $('#tabbody'); if (tb && tb.dataset.vh !== html) { tb.innerHTML = html; tb.dataset.vh = html; } return;
  }
  { const tb = $('#tabbody'); if (tb?.dataset.vh) { tb.innerHTML = ''; delete tb.dataset.vh; } }
  const c = ST.c, {q} = queueNow(), cls = id => (c.classes.find(k => k.id === id) || {}).name || '', cl = c.classes || [];
  const PAGE = 8, pages = Math.max(1, Math.ceil(cl.length / PAGE)), pg = tvi % pages, shown = cl.slice(pg * PAGE, pg * PAGE + PAGE);
  const rowsN = shown.length <= 4 ? 8 : (shown.length <= 6 ? 7 : 6);
  if (!tvt) tvt = setInterval(() => { tvi++; if (ST.drawn === 'tv') tv(); }, 12000);
  const active = new Set(); (c.courses || []).forEach(co => { const o = q.courses[co.id]; if (o?.running) active.add(o.running.classId); if (o?.called) active.add(o.called.classId); });
  const done = ST.runs.filter(r => r.state === 'done').length, total = ST.runs.length;
  const left = (c.courses || []).map(co => { const o = q.courses[co.id] || {onDeck: []}, r = o.running, sc = r && ST.scores.find(x => x.id === r.id);
    return `<div class="tvc"><div class="tvc-h">${esc(co.name)}</div>
    <div class="lbl">Running now</div>${r ? `<div class="tvbig">${esc(dn(r))}</div><div class="tvcls">${esc(cls(r.classId))}</div>
      <div class="tvlive"><span class="tvtimer" data-st="${r.startedAt || 0}" data-stop="${r.stoppedMs ?? ''}" data-pa="${r.pausedAt || ''}" data-pm="${r.pausedMs || 0}" data-lim="${(c.timeLimitSec || 180) * 1000}">--:--</span><span class="tvscore">${sc ? sc.total : 0} pts${sc?.pointOut ? ' · OUT' : ''}</span></div>` : '<div class="tvbig dim">—</div>'}
    ${o.called ? `<div class="lbl">At the line</div><div class="tvmid">${esc(dn(o.called))} <span class="tvcls">${esc(cls(o.called.classId))}</span></div>` : ''}
    <div class="lbl">On deck</div>${o.onDeck.map(x => `<div class="tvdeck"><b>${esc(dn(x))}</b> <span class="tvcls">${esc(cls(x.classId))}</span></div>`).join('') || '<div class="tvdeck dim">—</div>'}</div>`; }).join('');
  const board = shown.map(k => { const rows = rankClass(ST.scores.filter(s => s.classId === k.id));
    return `<div class="tvk ${active.has(k.id) ? 'live' : ''}"><div class="tvk-h"><span>${esc(k.name)}</span>${active.has(k.id) ? '<span class="onair">LIVE</span>' : ''}</div>
    ${rows.length ? rows.slice(0, rowsN).map(r => `<div class="tvr"><b class="rk r${Math.min(r.rank, 4)}">${r.rank}</b><span class="nm">${esc(dn(r))}${r.pointOut ? ' <i class="out">OUT</i>' : ''}</span><b class="sc">${r.total}</b><span class="tm">${fmtTime(r.timeMs)}</span></div>`).join('') + (rows.length > rowsN ? `<div class="more">+${rows.length - rowsN} more</div>` : '') : '<div class="none">No scores yet</div>'}</div>`; }).join('');
  // Only the parts that change are redrawn, so the logo and title never reload (they flickered on every update).
  const title = `${c.theme === 'rumble' ? '<img class="jeepmark" src="mrr/jeep-320.png" alt="">' : ''}${titleHtml(c)}`, prog = `Runs done ${done} / ${total}${pages > 1 ? ` · page ${pg + 1}/${pages}` : ''}`;
  const withScores = cl.filter(k => ST.scores.some(s => s.classId === k.id && s.status === 'final')), pk = withScores.length ? withScores[tvi % withScores.length] : null;
  const podMain = pk ? `<div class="tvpodium"><div class="tvpod-h">${esc(pk.name)}</div>${podium(rankClass(ST.scores.filter(s => s.classId === pk.id)))}<div class="sub">${withScores.length > 1 ? `Class ${withScores.indexOf(pk) + 1} of ${withScores.length}` : ''}</div></div>` : '<div class="none">No results yet</div>';
  const snd = actx && actx.state === 'running' ? '' : '<span class="sub">Tap anywhere once to enable sound</span> ', main = ST.tvPodium ? podMain : `<div class="tvleft">${left}</div><div class="tvboard">${board || '<div class="none">No classes yet</div>'}</div>`;
  const root = $('#tabbody .tvroot'), put = (sel, html) => { const el = root.querySelector(sel); if (el && el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; } };
  if (!root) $('#tabbody').innerHTML = `<div class="tvroot"><div class="tvhead"><div class="t" data-h="${esc(title)}">${title}</div><div class="prog">${prog}</div><div><span class="tvsnd">${snd}</span><a class="btn sm" href="#/c/${ST.cid}/check">Check</a> <button class="btn sm" data-a="tvpod">${ST.tvPodium ? 'Live board' : 'Podium'}</button> <button class="btn sm" data-a="fs">Full screen</button> <a class="btn sm" href="#/c/${ST.cid}/live">Exit</a></div></div>
  <div class="tvmain">${main}</div></div>`;
  else { const t = root.querySelector('.tvhead .t'); if (t.dataset.h !== title) { t.innerHTML = title; t.dataset.h = title; } put('.prog', prog); put('.tvsnd', snd); put('.tvmain', main); }
  clearInterval(tmr);
  // The lead judge's stop writes run.stoppedMs; the TV freezes there (it kept counting down before). A time out holds it, marked PAUSED.
  const tick = () => document.querySelectorAll('.tvtimer').forEach(el => { const st = Number(el.dataset.st); if (!st) return; const k = tvClock(st, el.dataset.stop === '' ? null : el.dataset.stop, Number(el.dataset.lim), now(), {pausedAt: Number(el.dataset.pa) || null, pausedMs: Number(el.dataset.pm) || 0}); el.textContent = k.text; el.classList.toggle('paused', k.paused); el.style.color = k.stopped ? 'var(--moss)' : (k.warn ? 'var(--acc)' : ''); });
  tick(); tmr = setInterval(tick, 250);
}
// ---------- media ----------
function media() {
  const url = ST.c.playlistUrl || '', m = /[?&]list=([\w-]+)/.exec(url);
  paint($('#tabbody'), m ? `<iframe class="yt" src="https://www.youtube.com/embed/videoseries?list=${m[1]}" allowfullscreen loading="lazy"></iframe><p><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Open playlist on YouTube</a></p>` : '<p class="muted">No videos posted yet.</p>');
}

// ---------- setup / builder (admin) ----------
let D = null;
const formTemplates = () => (ST.forms || []).filter(f => user?.admin || !f.compId || f.compId === ST.c?.compId);
async function formAction(t) {
  const a = t.dataset.fb, F = D.regForm, i = Number(t.dataset.i);
  if (a === 'add') F.fields.push({id: newFieldId(), type: 'text', label: 'New question', required: false, options: []});
  else if (a === 'del') { if (!confirm(`Remove "${F.fields[i].label}"? Answers already given stay on those registrations.`)) return; F.fields.splice(i, 1); }
  else if (a === 'up' && i > 0) [F.fields[i - 1], F.fields[i]] = [F.fields[i], F.fields[i - 1]];
  else if (a === 'down' && i < F.fields.length - 1) [F.fields[i + 1], F.fields[i]] = [F.fields[i], F.fields[i + 1]];
  else if (a === 'load') { const v = $('#fbsel')?.value; if (!v) return toast('Choose a form first.');
    const src = v.startsWith('b:') ? BUILT_IN_FORMS.find(f => f.id === v)?.regForm : (ST.forms || []).find(f => f.id === v.slice(2))?.regForm; if (!src) return;
    if (!confirm('Replace this event\u2019s registration form? Press Save afterwards to keep it.')) return; D.regForm = JSON.parse(JSON.stringify(formOf({regForm: src}))); }
  else if (a === 'save') { const name = await ask({title: 'Save form template', message: 'Name for this form template:', value: (compById(ST.c.compId)?.name || D.name || 'Registration') + ' form', ok: 'Save'}); if (!name?.trim()) return;
    await db.add('forms', {name: name.trim(), regForm: JSON.parse(JSON.stringify(F)), compId: ST.c.compId || '', createdBy: user.uid, ts: Date.now()}); toast(`Saved "${name.trim()}".`); return; }
  ST.drawn = null; setup();
}
// Once a run is scored or a judge has a card open, a new version of the ruleset isn't offered.
const rulesLocked = () => (ST.scores || []).length > 0 || (ST.cards || []).length > 0;
function soundSetOptions() {
  watchSets(); const cur = D?.soundSet || '', sets = visibleSets(D?.compId || ''), comp = compById(D?.compId);
  return `<option value="">${comp ? `${esc(comp.name)} pack` : 'Built-in sounds'}</option>${sets.map(x => `<option value="${esc(x.id)}" ${x.id === cur ? 'selected' : ''}>Saved set: ${esc(x.name)}${x.compId !== D?.compId ? ` (from ${esc(compById(x.compId)?.name || 'another competition')})` : ''}</option>`).join('')}
    ${cur && !setById(cur) ? `<option value="${esc(cur)}" selected>Saved set (deleted or not shared): using the ${comp ? 'competition pack' : 'built-in sounds'}</option>` : ''}`;
}
// Older events: contest days come from the dates list, and the Registration open switch becomes a mode.
function migrateDates(d) {
  if (!d.start) {
    const {start, end} = eventDays(d), contest = (d.dates || []).filter(x => x?.date && /contest|race|event|comp/i.test(x.label || ''));
    d.start = start; d.end = end;
    if (start) d.dates = (d.dates || []).filter(x => x?.date && !(contest.length ? contest.includes(x) : true));
  }
  d.dates = (d.dates || []).filter(x => x && (x.date || x.label));
  if (!d.regMode) d.regMode = d.regOpen ? 'auto' : 'closed';
  d.tz = tzOf(d); d.regOpenAt = d.regOpenAt || {date: '', time: ''}; d.regCloseAt = d.regCloseAt || {date: '', time: ''};
}
const browserTz = () => { try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; return TZS.some(([k]) => k === z) ? z : DEFAULT_TZ; } catch (e) { return DEFAULT_TZ; } };
function regNowHTML(d) {
  const s = regState({...d, ...regFields(d)}), {start} = eventDays(d), warn = [];
  if (!start) warn.push('Add the contest days so registration closes by itself after the event.');
  if (d.regMode === 'auto' && s.from && s.until && s.from >= s.until) warn.push('The opening time is after registration closes, so it will never open.');
  return `<div class="${s.open ? 'good' : 'note'}"><b>Right now:</b> ${esc(regLine(s))}${s.why === 'before' && s.until ? `, until ${esc(fmtWhen(closeShown(s.until, s.tz), s.tz))}` : ''}.</div>${warn.map(w => `<div class="note">${esc(w)}</div>`).join('')}`;
}
// ---------- share ----------
// Short links (/s/c/{id}, /s/k/{id}) show the event's name, dates and banner in text-message and social previews.
async function shareLink(kind, id) {
  const c = kind === 'c' ? (ST.c || {}) : (compById(id) || {}), name = c.name || 'Switchback';
  const url = DEMO ? `${location.origin}/#/${kind}/${id}` : `${location.origin}/s/${kind}/${id}`;
  const text = kind === 'c' ? [fmtDays(c), c.location].filter(Boolean).join(' \u00b7 ') : 'Events, results and season standings';
  if (navigator.share) { try { await navigator.share({title: name, text: name + (text ? ' \u2014 ' + text : ''), url}); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Link copied. Paste it anywhere to share.'); }
  catch (e) { ask({title: 'Share link', message: 'Copy this link to share it:', value: url, readonly: true, ok: 'Done', cancel: ''}); }
}
// ---------- duplicate an event ----------
// Copies the saved setup of this event to a new one. Not copied: entries, runs, scores, check-ins and other event-day
// data (they live in sub-collections), the announcement record, and publishing (asked in the dialog).
// Setup: which season this event is in (by its date unless the organizer picks one, or its series' season), which
// series, and whether it counts toward the season. src is the Setup draft (organizers, saved with Save contest) or the
// event itself (moderators with Event setup: each change saves at once, data-ms).
function seasonSetupHTML(src = D, attr = 'data-p') {
  const list = seasonsOf(src?.compId || ''); if (!src?.compId) return '';
  if (!list.length) return `<p class="sub">Seasons are set up on the <a href="#/k/${esc(src.compId)}">competition page</a> under Seasons.</p>`;
  const start = eventDays(src).start, auto = seasonsOnDate(list, start), xs = seriesById(src.seriesId || '');
  const pick = xs?.season || (src.seasonId && list.find(x => x.id === src.seasonId)), cur = pick || auto[0];
  const outside = pick && start && (start < pick.start || start > pick.end);
  const warn = outside ? `<p class="sub warnline">${esc(start)} is outside ${esc(pick.name)} (${esc(rangeText(pick))}). Change the date, pick another season, or extend the season on the competition page.</p>`
    : !pick && auto.length > 1 ? `<div class="note warnline">This date is in ${auto.length} seasons: ${auto.map(x => esc(x.name)).join(' and ')}. Which one is this event in?<div class="row wrap" style="margin-top:6px">${auto.map(x => `<button class="btn sm" data-a="pickseason" data-v="${esc(x.id)}" data-m="${attr === 'data-p' ? '' : '1'}">${esc(x.name)}</button>`).join('')}</div></div>` : '';
  const series = cur ? (cur.series || []) : [];
  return `<div id="seasonbox"><div class="row wrap"><label class="f2">Season<select ${attr}="seasonId" ${xs ? 'disabled' : ''}><option value="">${auto[0] ? `By date: ${esc(auto[0].name)}` : 'By date: no season covers it yet'}</option>${list.slice().sort((x, y) => String(y.start).localeCompare(String(x.start))).map(x => `<option value="${esc(x.id)}" ${pick?.id === x.id && (src.seasonId || xs) ? 'selected' : ''}>${esc(x.name)} (${esc(rangeText(x))})</option>`).join('')}</select></label>
  <label class="f2">Series<select ${attr}="seriesId"><option value="">${series.length ? 'Not in a series (one-off event)' : 'No series in this season'}</option>${series.map(x => `<option value="${esc(x.id)}" ${xs?.series.id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div>${xs ? `<p class="sub">A series round is always in its series\u2019 season (${esc(xs.season.name)}).</p>` : ''}${warn}
  <label class="f" style="font-weight:400"><input type="checkbox" ${attr}="countsSeason" ${src.countsSeason === false ? '' : 'checked'}> Counts toward ${cur ? esc(cur.name) : 'season'} standings <span class="muted">(off for a fun run)</span></label>
  <p class="sub">A truck that wins Best in Show can\u2019t win again until the next season. Seasons and series are managed on the <a href="#/k/${esc(src.compId)}">competition page</a>.</p></div>`;
}
// Setup: the competition's classes, each switched on or off for this event (m = a moderator's change, saved at once).
function classPickHTML(src, m = '') {
  const comp = compById(src?.compId || ''); if (!comp?.classes?.length) return '';
  const se = seasonById(contestSeasonId(src)), rows = classRows(src.classes, comp.classes, se).filter(r => r.cc);
  return `<div id="clpick"><p class="sub" style="margin-top:0">The competition\u2019s classes. Tick the ones this event runs.${se ? ` Classes ${esc(se.name)} has off are event-only here.` : ''}</p><div class="row wrap">${rows.map(r => `<label class="chip" style="font-weight:400"><input type="checkbox" data-a="clson" data-id="${esc(r.cc.id)}" data-m="${m}" ${r.on ? 'checked' : ''}> ${esc(r.cc.name)}${r.inSeason ? '' : ' <span class="pill w">off this season</span>'}</label>`).join('')}</div></div>`;
}
// Switches a competition class on or off in a class list; returns the new list, or null when cancelled.
function toggleClass(list, comp, ccId, courseId) {
  const cc = comp.classes.find(x => x.id === ccId); if (!cc) return null;
  const i = list.findIndex(k => compClassOf(k, comp.classes)?.id === ccId);
  if (i < 0) return [...list, eventClassFrom(cc, courseId, 'k' + uid8())];
  const kid = list[i].id, n = (ST.entries || []).filter(e => !e.withdrawn && (e.counts?.[kid] || Object.values(e.kidCounts?.[kid] || {}).some(Boolean))).length;
  if (n && !confirm(`${n} driver${n > 1 ? 's are' : ' is'} entered in ${list[i].name}. Take it off this event anyway? Their entry in that class is dropped.`)) return null;
  return list.filter((_, j) => j !== i);
}
// Moderators with the Event setup job see only this part of Setup.
function modSetup() {
  $('#tabbody').innerHTML = `<div class="card"><h3>Season and series</h3><p class="sub">You can pick this event\u2019s season and series, whether it counts toward standings, and which classes it runs. Changes save right away. Everything else in Setup is up to the organizers.</p>${seasonSetupHTML(ST.c, 'data-ms')}</div>`;
}
const redrawSeasonBox = () => { const el = $('#seasonbox'); if (el) el.outerHTML = STAFF() ? seasonSetupHTML() : seasonSetupHTML(ST.c, 'data-ms'); };
// A season or series change: keep them consistent (picking a series also puts the event in its season; picking a
// season drops a series from another season).
function seasonPatch(src, key, v) {
  const p = {[key]: v};
  if (key === 'seriesId' && v) p.seasonId = seriesById(v)?.season.id || src.seasonId || '';
  if (key === 'seasonId' && src.seriesId && seriesById(src.seriesId)?.season.id !== v) p.seriesId = '';
  return p;
}
// Permanent ids for this registration's youth drivers: kept when the name didn't change, else the parent's saved youth
// driver with the same nickname, else a new one (queued in ST.newKids to save to the profile). Unnamed: ''.
function youthIds(nk, names) {
  const key = x => nick(x).toLowerCase(), old = ST.mine || {}, saved = ST.profile?.kids || []; ST.newKids = [];
  return Array.from({length: nk}, (_, j) => {
    const n = names[j]; if (!n) return '';
    if (old.kidIds?.[j] && key(old.kidNames?.[j]) === key(n)) return old.kidIds[j];
    const hit = [...saved, ...ST.newKids].find(k => key(k.nick) === key(n)); if (hit) return hit.id;
    const id = 'y' + uid8() + uid8(); ST.newKids.push({id, nick: n}); return id;
  });
}
const DUP_SKIP = ['id', '_cid', '_pin', 'createdBy', 'createdAt', 'published', 'regOpen', 'regMode', 'regFrom', 'regUntil', 'regAnnounced', 'regOpenAt', 'regCloseAt', 'start', 'end', 'dates', 'about', 'name', 'prizeFinal', 'prizeSkip', 'prizeNotified', 'vote', 'calSeq', 'seasonId', 'season', 'seriesId'];
// Fields other screens change live (prizes, voting). Saving Setup keeps their current values instead of the copy it opened with.
const LIVE_KEYS = ['prizeFinal', 'prizeSkip', 'prizeNotified', 'vote', 'showShine', 'raffle', 'regAnnounced', 'prizeOrder', 'prizeSeq', 'nudges'];
const dayDiff = (a, b) => Math.round((Date.UTC(...b.split('-').map((x, i) => i === 1 ? x - 1 : +x)) - Date.UTC(...a.split('-').map((x, i) => i === 1 ? x - 1 : +x))) / 864e5);
const addDays = (d, n) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };
function dupDialog() {
  const c = ST.c; if (!c) return; const old = eventDays(c);
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'dupm';
  ov.innerHTML = `<div class="modalbox" role="dialog" aria-label="Duplicate event"><h2 style="margin-top:0">Duplicate event</h2>
  <p class="sub">Makes a new event with this one’s saved setup: classes and limits, courses, scoring, registration form, theme, competition and sounds. Entries, runs and scores are not copied.</p>
  <label class="f">Name of the new event</label><input type="text" id="dp_name" value="${esc(c.name || '')}">
  <h4 style="margin:14px 0 4px">Contest days</h4>
  <div class="row wrap"><label class="f2">Start<input type="date" id="dp_start"></label><label class="f2">End<input type="date" id="dp_end"></label>
  <label class="f2">Time zone<select id="dp_tz">${TZS.map(([k, v]) => `<option value="${k}" ${tzOf(c) === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
  <p class="sub">Leave End blank for a one-day event.</p>
  ${(c.dates || []).filter(d => d.date).length ? `<p class="sub" id="dp_other">Other dates (${(c.dates || []).filter(d => d.date).map(d => esc(d.label || 'date')).join(', ')}) move by the same number of days as the start.</p>` : ''}
  <h4 style="margin:14px 0 4px">Registration</h4>
  <div class="radio"><label><input type="radio" name="dp_reg" value="now" checked> Open right away (as soon as the event is published)</label><label><input type="radio" name="dp_reg" value="at"> Open on a date</label></div>
  <div id="dp_at" class="regat off"><label class="f">Opens</label><div class="row"><input type="date" id="dp_od"><input type="time" id="dp_ot" value="19:00"></div>
    <label class="f">Closes early <span class="muted">(optional)</span></label><div class="row"><input type="date" id="dp_cd"><input type="time" id="dp_ct"></div></div>
  <p class="sub">Either way, registration closes by itself when the last contest day ends.</p>
  <label class="f">About this event <span class="muted">(check it over: dates, prices, anything that changed)</span></label><textarea id="dp_about" rows="7">${esc(c.about || '')}</textarea>
  <div class="radio"><label><input type="checkbox" id="dp_pub"> Publish the new event now (visible to the public)</label></div>
  <div id="dp_msg"></div>
  <div class="row" style="margin-top:12px"><button class="btn pri" data-a="dupgo">Create the new event</button><button class="btn" data-a="dupx">Cancel</button></div></div>`;
  document.body.appendChild(ov);
  ov.addEventListener('change', e => { if (e.target.name === 'dp_reg') $('#dp_at').classList.toggle('off', e.target.value !== 'at');
    if (e.target.id === 'dp_start') { const en = $('#dp_end'); en.min = e.target.value; if (en.value && en.value < e.target.value) en.value = ''; } });
  setTimeout(() => $('#dp_start')?.focus(), 50);
}
async function dupCreate() {
  const c = ST.c, msg = $('#dp_msg'), bad = t => { msg.innerHTML = `<div class="note">${esc(t)}</div>`; };
  const name = $('#dp_name').value.trim(), start = $('#dp_start').value, end = $('#dp_end').value || start, tz = $('#dp_tz').value;
  if (!name) return bad('Give the new event a name.');
  if (!start) return bad('Pick the first contest day.');
  if (end < start) return bad('The end date is before the start date.');
  const at = document.querySelector('input[name=dp_reg]:checked')?.value === 'at';
  const regOpenAt = at ? {date: $('#dp_od').value, time: $('#dp_ot').value} : {date: '', time: ''}, regCloseAt = at ? {date: $('#dp_cd').value, time: $('#dp_ct').value} : {date: '', time: ''};
  if (at && !regOpenAt.date) return bad('Pick the date registration opens, or choose "Open right away".');
  const old = eventDays(c).start, shift = old ? dayDiff(old, start) : 0;
  const dates = old ? (c.dates || []).filter(d => d.date).map(d => ({...d, date: addDays(d.date, shift)})) : [];
  const keep = Object.fromEntries(Object.entries(c).filter(([k]) => !DUP_SKIP.includes(k)));
  const doc = {...keep, name, about: $('#dp_about').value, start, end, tz, dates, published: $('#dp_pub').checked, regMode: 'auto', regOpenAt, regCloseAt, regAnnounced: 0, createdBy: user.uid, copiedFrom: ST.cid};
  Object.assign(doc, regFields(doc), {regOpen: true});
  const w = regState(doc, now());
  if (w.until && w.until <= now()) return bad('Those contest days are already over.');
  if (at && w.from && w.until && w.from >= w.until) return bad('Registration would open after it closes. Check the dates.');
  const id = slug(name).slice(0, 24) + '-' + uid8();
  $('[data-a=dupgo]').disabled = true; msg.innerHTML = '<p class="muted">Creating…</p>';
  try { await db.set('contests/' + id, doc, false); }
  catch (e) { $('[data-a=dupgo]').disabled = false; return bad('Could not create the event: ' + e.message); }
  for (const p of ST.prizes || []) { const {id: _p, winner: _w, handoff: _h, handoffAt: _ha, tracking: _t, stockTaken: _st, ...plan} = p; await db.set(`contests/${id}/prizes/${_p}`, {...plan, ...(plan.make?.needed ? {make: {...plan.make, status: 'todo', reminded: {}}} : {}), ts: Date.now()}, false).catch(() => {}); if (ST.costs?.[_p]) await db.set(`contests/${id}/prizeCosts/${_p}`, {cost: ST.costs[_p]}, false).catch(() => {}); }
  for (const g of (await db.list(`contests/${ST.cid}/commonPrizes`).catch(() => [])) || []) { const {id: gid, ...rest} = g; await db.set(`contests/${id}/commonPrizes/${gid}`, rest, false).catch(() => {}); }
  $('#dupm')?.remove(); toast(`Created "${name}". Check the setup, then publish when it’s ready.`); location.hash = `#/c/${id}/setup`;
}
// Show and Shine data changed: refresh whatever screen shows it.
function ssRefresh() {
  const t = ST.tab;
  if (t === 'shine') { draw(t); return; }
  if (t === 'vote') { if (!document.activeElement?.matches?.('#ss_kid')) draw(t); return; }
  if (['prizes', 'info', 'checkin'].includes(t)) { ST.drawn = null; draw(t); }
}
function setup() {
  if (!STAFF()) return modSetup();
  if (!D || ST.cid !== D._cid) { D = JSON.parse(JSON.stringify(ST.c)); D._cid = ST.cid; D.regForm = JSON.parse(JSON.stringify(formOf(D))); D.scoreButtons = D.scoreButtons || []; D.timePenalty = D.timePenalty ?? 10; D.pointOut = D.pointOut ?? 0; migrateDates(D); db.get(`contests/${ST.cid}/private/judging`).then(p => { if (p && D && !D._pin) { D._pin = p.pin; const i = document.querySelector('[data-p=_pin]'); if (i) i.value = p.pin; } }).catch(() => {}); }
  const t = (path, label, type = 'text') => `<label class="f">${label}</label><input type="${type}" data-p="${path}" value="${esc(get(D, path))}">`;
  $('#tabbody').innerHTML = `${user?.admin || isOrgOf(D.compId || '') ? '' : '<!--'}<div class="card dupbar"><div><b>Running this event again?</b><div class="sub">Copy its setup (classes, courses, scoring, registration form, theme, sounds) to a new date.</div></div><button class="btn" data-a="dupe">Duplicate event\u2026</button></div>${user?.admin || isOrgOf(D.compId || '') ? '' : '-->'}<div class="card"><h3>Basics</h3>${t('name', 'Contest name')}${t('location', 'Location')}${t('bannerUrl', 'Banner image link (optional, https://)', 'url')}<label class="f">Theme</label><select data-p="theme">${Object.entries(THEMES).map(([k, v]) => `<option value="${k}" ${(D.theme || '') === k ? 'selected' : ''}>${v}</option>`).join('')}</select><label class="f">Accent color <span class="muted">(${D.accent ? 'custom' : 'using the theme\u2019s color'})</span></label><div class="row"><input type="color" data-p="accent" value="${esc(D.accent || (D.theme === 'rumble' ? '#44d62c' : '#c4501b'))}">${D.accent ? '<button class="btn sm" data-a="accreset">Use theme color</button>' : ''}</div>
  <label class="f">About</label><textarea data-p="about">${esc(D.about)}</textarea>
  <h4 style="margin:16px 0 4px">Contest days</h4>
  <div class="row wrap"><label class="f2">Start<input type="date" data-p="start" value="${esc(D.start || '')}"></label><label class="f2">End<input type="date" data-p="end" value="${esc(D.end || '')}" min="${esc(D.start || '')}"></label>
    <label class="f2">Time zone<select data-p="tz">${TZS.map(([k, v]) => `<option value="${k}" ${D.tz === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
  <div class="row wrap"><label class="f2">Starts each day at<input type="time" data-p="dayStart" value="${esc(D.dayStart || '')}"></label><label class="f2">Ends each day at<input type="time" data-p="dayEnd" value="${esc(D.dayEnd || '')}"></label></div>
  ${seasonSetupHTML()}
  <p class="sub">The times go on drivers’ calendars. Leave them blank for all-day calendar entries. They also set competition hours: judges and moderators can only send drivers phone alerts from an hour before the start to two hours after the end of each contest day (all day when blank). Organizers can send any time.</p>
  <p class="sub">For a one-day event, leave End blank or the same as Start. Registration always closes when the last contest day ends.</p>
  <label class="f">Other dates <span class="muted">(setup day, practice night… shown on the event page; they don’t affect registration)</span></label>${(D.dates || []).map((d, i) => `<div class="row"><input type="date" data-p="dates.${i}.date" value="${esc(d.date)}"><input type="text" class="grow" data-p="dates.${i}.label" value="${esc(d.label)}" placeholder="Label (e.g. Setup night)"><button class="rm" data-a="deldate" data-i="${i}">remove</button></div>`).join('')}<button class="btn sm" data-a="adddate">+ Add date</button>
  <div class="radio"><label><input type="checkbox" data-p="published" ${D.published ? 'checked' : ''}> Published (visible to the public)</label></div>
  <h4 style="margin:16px 0 4px">Registration</h4>
  <div class="radio">${[['auto', 'Automatic: follow the dates below'], ['open', 'Open now'], ['closed', 'Closed now']].map(([v, l]) => `<label><input type="radio" name="regMode" data-p="regMode" value="${v}" ${D.regMode === v ? 'checked' : ''}> ${l}</label>`).join('')}</div>
  <div class="regat ${D.regMode === 'auto' ? '' : 'off'}" id="regat">
    <label class="f">Opens <span class="muted">(blank: as soon as the event is published)</span></label><div class="row"><input type="date" data-p="regOpenAt.date" value="${esc(D.regOpenAt?.date || '')}"><input type="time" data-p="regOpenAt.time" value="${esc(D.regOpenAt?.time || '')}"></div>
    <label class="f">Closes early <span class="muted">(blank: when the last contest day ends)</span></label><div class="row"><input type="date" data-p="regCloseAt.date" value="${esc(D.regCloseAt?.date || '')}"><input type="time" data-p="regCloseAt.time" value="${esc(D.regCloseAt?.time || '')}"></div>
    <p class="sub">A blank time means midnight for opening, and the end of that day for closing. When registration opens on a set date, drivers from this competition’s past events get an email and a phone alert (if they turned alerts on).</p></div>
  <p class="sub">${D.regMode === 'open' ? 'Open now still closes by itself when the last contest day ends.' : D.regMode === 'closed' ? 'Nobody can register until you change this. Staff can still add walk-ups at check-in.' : ''}</p>
  <div id="regnow">${regNowHTML(D)}</div></div>
  ${user?.admin ? `<div class="card"><h3>Competition</h3><p class="sub">Which competition this event belongs to. Its moderators can run it. Only admins can change this.</p><select data-p="compId"><option value="">None (admins only)</option>${comps().map(k => `<option value="${k.id}" ${D.compId === k.id ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></div>` : (compById(D.compId) ? `<p class="sub">Part of <a href="#/k/${D.compId}">${esc(compById(D.compId).name)}</a>.</p>` : '')}
  <div class="card"><h3>Sounds</h3><p class="sub">${compById(D.compId) ? `By default this event uses the ${esc(compById(D.compId).name)} sound pack for the countdown, timer and call sounds. Pick a saved set to give just this event different sounds.` : 'Pick a saved set of sounds for this event, or keep the built-in sounds.'}</p>
  <label class="f">Sounds for this event</label><select id="ssel" data-p="soundSet">${soundSetOptions()}</select><p class="sub">Changes apply right away on every device.</p>
  ${compById(D.compId) ? `<a class="btn sm" href="#/k/${D.compId}/sounds">Edit sound pack and sets</a>` : ''}</div>
  <div class="card"><h3>Check-in and entry fees</h3>
    <label class="f">How this event takes entry fees</label><div class="row wrap">${PAY.map(([m, l]) => `<label style="font-weight:400"><input type="checkbox" data-p="fees.${m}" ${D.fees?.[m] ? 'checked' : ''}> ${l}</label>`).join('')}</div>
    <p class="sub">At check-in, after a driver is marked present, you pick how they paid (or split it between two). For PayPal, Zelle, Venmo and Cash App, the payment code shows for them to scan.</p>
    <div class="row wrap" style="align-items:center"><span>Payment codes shown: <b>${D.payTo?.name ? esc(D.payTo.name) + '\u2019s' : 'whoever is checking people in'}</b></span><button class="btn sm" data-py="payme">Use my payment codes</button><a class="btn sm" href="#/me">Edit my codes in My garage</a></div>
    <h4>No-show timer</h4>
    <label class="f" style="font-weight:400"><input type="checkbox" data-p="noShow.on" ${D.noShow?.on ? 'checked' : ''}> When a driver is called, count down the time they have to reach the line</label>
    <label class="f2">Minutes to reach the line<input type="number" min="1" max="30" step="1" data-p="noShow.mins" data-n="1" value="${Number(D.noShow?.mins) || 3}"></label>
    <p class="sub">When time runs out, run control shows it in red, and one tap on <b>No-show (to back)</b> moves them to the back of the line. The driver's phone shows how long they have.</p></div>
  <div class="card"><h3>Show and Shine</h3><p class="sub">${ST.c?.showShine?.on ? 'This event has a Show and Shine.' : 'No Show and Shine at this event yet.'} Turn it on, run the voting and see this season\u2019s past winners in <a href="#/c/${esc(ST.cid)}/shine">Manage \u2192 Show &amp; Shine</a>.</p></div>
  <div class="card"><h3>Courses</h3>${(D.courses || []).map((co, i) => `<div class="row"><input type="text" class="grow" data-p="courses.${i}.name" value="${esc(co.name)}"><button class="rm" data-a="delcourse" data-i="${i}">remove</button></div>
    <div class="row cgrow"><input type="url" class="grow" id="cg_${i}" placeholder="Crawlagon share link (optional)" value="${esc(co.crawlagon || '')}"><button class="btn sm" data-a="cgimport" data-i="${i}">${co.map ? 'Re-import' : 'Import'}</button></div>
    ${co.map ? `<details><summary class="sub">Course map from Crawlagon: ${esc(gateCountText(co.map))}</summary>${courseMapSVG(co.map)}<button class="btn sm" data-a="cgclear" data-i="${i}">Remove map</button></details>` : ''}`).join('')}<button class="btn sm" data-a="addcourse">+ Add course</button></div>
  <div class="card"><h3>Classes</h3>${classPickHTML(D)}${(D.classes || []).map((k, i) => { const only = eventOnly(k, compById(D.compId)?.classes, seasonById(contestSeasonId(D))); return `<div class="card"><div class="row"><input type="text" class="grow" data-p="classes.${i}.name" value="${esc(k.name)}" placeholder="Class name">${only ? '<span class="pill w">event-only</span>' : ''}<button class="rm" data-a="delclass" data-i="${i}">remove</button></div>${only ? `<label class="f" style="font-weight:400;margin-top:4px"><input type="checkbox" data-p="classes.${i}.counts" ${k.counts ? 'checked' : ''}> Counts toward season and series standings</label>` : ''}
   <div class="row"><select data-p="classes.${i}.courseId">${(D.courses || []).map(co => `<option value="${co.id}" ${k.courseId === co.id ? 'selected' : ''}>${esc(co.name)}</option>`).join('')}</select>
   <span class="sub">18+ $</span><input type="number" style="width:80px" data-p="classes.${i}.feeAdult" data-n="1" value="${k.feeAdult}"><span class="sub">17 &amp; under $</span><input type="number" style="width:80px" data-p="classes.${i}.feeYoung" data-n="1" value="${k.feeYoung}"><span class="sub">Limit (drivers, blank = none)</span><input type="number" min="0" style="width:80px" data-p="classes.${i}.limit" data-nn="1" value="${k.limit ?? ''}"></div>
   <label class="f">Rules for this class (shown on the sign-up page and in the confirmation email)</label><textarea data-p="classes.${i}.rules">${esc(k.rules)}</textarea></div>`; }).join('')}<button class="btn sm" data-a="addclass">${compById(D.compId)?.classes?.length ? '+ Event-only class' : '+ Add class'}</button></div>
  ${builderHTML(D.regForm, esc, formTemplates())}
  <div class="card"><h3>Scoring (lowest total wins)</h3>
  <div class="rsbox"><label class="f" style="margin-top:0">Start from a ruleset</label><div class="row"><select id="rssel" class="grow">${rulesetOptions(D.compId || '')}</select><button class="btn sm" data-a="applyrs">Apply</button></div>
  ${D.ruleset?.name ? `<p class="sub">Using <b>${esc(D.ruleset.name)}</b>${D.ruleset.version ? ` (${esc(D.ruleset.version)})` : ''}. Changes below are fine: they only affect this contest.</p>` : ''}
  <div id="rsnew">${newerRulesetHTML(D, rulesLocked())}</div>
  <button class="btn sm" data-a="savers">Save this scoring as a ruleset</button>${D.compId ? ` <a class="btn sm" href="#/k/${esc(D.compId)}">Manage rulesets</a>` : ''}</div>
  <p class="sub">Each button adds its points per tap; the judge can also tap minus. Negative points are awards, such as gate progress.</p><div id="sbrows">${(D.scoreButtons || []).map((b, i) => `<div class="row sbrow" data-i="${i}"><button type="button" class="grip" data-grip="${i}" aria-label="Drag to reorder ${esc(b.label)} (or use the arrow keys)" title="Drag to reorder">\u2630</button><input type="text" class="grow" data-p="scoreButtons.${i}.label" value="${esc(b.label)}"><span class="sub">pts</span><input type="number" style="width:80px" data-p="scoreButtons.${i}.pts" data-n="1" value="${b.pts}"><button class="rm" data-a="delbtn" data-i="${i}">remove</button></div>`).join('')}</div><p class="sub">Drag \u2630 to change the order judges see the buttons in.</p><button class="btn sm" data-a="addbtn">+ Add scoring button</button>
  ${t('timeLimitSec', 'Run time limit (seconds)', 'number')}
  <label class="f">When time runs out</label><select data-p="timeoutRule"><option value="penalty" ${D.timeoutRule === 'dnf' ? '' : 'selected'}>Add penalty points</option><option value="dnf" ${D.timeoutRule === 'dnf' ? 'selected' : ''}>Score it as a DNF</option></select>
  ${t('timePenalty', 'Penalty points for running out of time (when adding penalty points)', 'number')}${t('pointOut', 'Point OUT: stop the run when penalty points reach this (0 = off; awards don\u2019t count)', 'number')}
  <label class="f">DNF score (blank = keep the actual points)</label><input type="text" inputmode="numeric" data-p="dnfScore" data-nn="1" value="${D.dnfScore ?? ''}"><p class="sub">A pointed-out run, or a timed-out run scored as a DNF, gets this plus any awards (gate progress) already earned.</p>
  <label class="f">How scoring works (shown on the Info page)</label><textarea data-p="scoringSummary" rows="5">${esc(D.scoringSummary || '')}</textarea>
  <label class="f">Runs between a driver's own runs</label><input type="number" min="0" max="10" style="width:80px" data-p="minGap" data-n="1" value="${D.minGap ?? 2}"><p class="sub">The schedule keeps at least this many runs' worth of time between one driver's runs, across all courses.</p>
  <label class="f">Rotate judges every</label><div class="row"><input type="number" min="0" max="50" style="width:80px" data-p="judgeBlock" data-n="1" value="${D.judgeBlock ?? 4}"><span class="sub">runs of difference (0 = never rotate). A standby judge takes over a seat when the seated judge has scored this many more runs.</span></div>
  <label class="f">Judges per run</label><select data-p="judgesPerRun"><option value="1" ${Number(D.judgesPerRun) === 2 ? '' : 'selected'}>1 judge</option><option value="2" ${Number(D.judgesPerRun) === 2 ? 'selected' : ''}>2 judges (both must agree before a score is final)</option></select>
  <label class="f">Judge PIN (judges enter this once to unlock scoring; use 6 digits)</label><div class="row"><input type="text" inputmode="numeric" class="grow" data-p="_pin" value="${esc(D._pin || '')}"><button class="btn sm" data-a="genpin">Generate</button></div></div>
  <div class="card"><h3>Rules, run settings, videos</h3><label class="f">General rules (everyone sees these)</label>${D.compId ? `<p class="sub">This is this event\u2019s own copy. To change it for several events at once, edit General rules on the <a href="#/k/${esc(D.compId)}">competition page</a>.</p>` : ''}<textarea data-p="generalRules">${esc(D.generalRules)}</textarea>
  ${t('deckSize', 'People on deck per course', 'number')}
  <div class="radio"><label><input type="checkbox" data-p="requireTech" ${D.requireTech ? 'checked' : ''}> Only queue entries that have passed tech inspection</label></div>
  ${t('playlistUrl', 'YouTube playlist link', 'url')}</div>
  <button class="btn pri big" data-a="savesetup">Save contest</button> <span id="ssm" class="sub"></span>
  <div class="card danger"><h3>Delete this event</h3><p class="sub">Removes the event with its registrations, runs, scores, judge cards and signatures. This can\u2019t be undone. To just hide it, untick Published above instead.</p>
  <button class="btn warn" data-a="delcontest">Delete event\u2026</button></div>`;
}
function get(o, p) { return p.split('.').reduce((a, k) => a?.[k], o) ?? ''; }
function put(o, p, v) { const ks = p.split('.'); ks.slice(0, -1).reduce((a, k) => (a[k] = a[k] ?? {}), o)[ks.at(-1)] = v; }

// ---------- judging ----------
// ---------- judges on duty ----------
// Who is judging a course = anyone the organizer added in Run control plus whoever holds a seat there.
function dutyMap() {
  const m = {}; Object.entries(ST.live?.judges || {}).forEach(([co, us]) => { m[co] = [...us]; });
  (ST.seats || []).forEach(s => ['lead', 'second'].forEach(k => { const u = s[k]?.uid; if (u) { m[s.id] = m[s.id] || []; if (!m[s.id].includes(u)) m[s.id].push(u); } }));
  return m;
}
const seatCourse = uid => (ST.seats || []).find(s => s.lead?.uid === uid || s.second?.uid === uid)?.id || null;
const dutyCourse = uid => seatCourse(uid) || Object.entries(ST.live?.judges || {}).find(([, us]) => us.includes(uid))?.[0] || null;
let jPick = null;   // a course the judge chose by tapping its tab; otherwise the Judge screen follows their assignment

// ---------- break requests ----------
// A seated judge asks for a break; every judge who isn't seated (standby) and every organizer is alerted.
// A standby judge taps "I'll cover" and takes over the seat as soon as no run is in progress on that course.
const openBreaks = () => (ST.breaks || []).filter(b => b.status === 'open' || b.status === 'covered');
const myBreak = () => openBreaks().find(b => b.uid === user?.uid);
const amStandby = () => !!user && (STAFF() || ST.judgeDoc) && !seatCourse(user.uid);
const courseName = co => (ST.c?.courses || []).find(x => x.id === co)?.name || 'a course';
const seatLabel = b => TWO() ? (b.seat === 'lead' ? 'lead judge' : 'second judge') : 'judge';
function standbyNote() { return amStandby() ? '<p class="sub">You\u2019re on standby. You\u2019ll be alerted when a judge asks for a break.</p>' : ''; }
function breakNote() {
  const b = myBreak(); if (!b) return '';
  return b.status === 'covered' ? `<p class="note"><b>${esc(b.coverName)}</b> is covering you. They\u2019ll take your seat ${courseBusy(b.courseId) ? 'when this run ends' : 'now'}.</p>`
    : `<p class="note">Break requested. Waiting for a standby judge\u2026 <button class="btn sm" data-a="brkcancel" data-id="${b.id}">Cancel</button></p>`;
}
const courseBusy = co => ST.runs.some(r => r.state === 'running' && (r.courseId || (ST.c.classes.find(k => k.id === r.classId) || {}).courseId) === co);
function breakBanner() {
  const el = $('#brk'); if (!el) return;
  const list = openBreaks().filter(b => b.uid !== user?.uid && (amStandby() || CAN('judges')));
  if (!list.length || !ST.c) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.innerHTML = list.map(b => `<div class="brkrow"><span><b>${esc(b.name)}</b> (${seatLabel(b)}, ${esc(courseName(b.courseId))}) ${b.status === 'covered' ? `is being covered by <b>${esc(b.coverName)}</b>.` : 'needs a break.'}</span>
    ${b.status === 'open' && amStandby() ? `<button class="btn pri sm" data-a="brkcover" data-id="${b.id}">I\u2019ll cover</button>` : ''}${b.status === 'open' && CAN('judges') ? `<button class="btn sm" data-a="brkcancel" data-id="${b.id}">Dismiss</button>` : ''}</div>`).join('');
}
function breakAlerts(list) {
  const seen = ST.brSeen || new Set(), first = !ST.brSeen; ST.brSeen = seen;
  list.forEach(b => {
    const key = b.id + ':' + b.status; if (seen.has(key)) return; seen.add(key); if (first) return;
    if (b.status === 'open' && b.uid !== user?.uid && (amStandby() || CAN('judges'))) { dingDong(); try { navigator.vibrate?.([300, 120, 300, 120, 300]); } catch (e) {} }
    if (b.status === 'covered' && b.uid === user?.uid) { onDeckChime(); toast(`${b.coverName} is covering you on ${courseName(b.courseId)}.`, null, 8000); }
    if (b.status === 'covered' && b.coverUid === user?.uid) toast(`You\u2019re covering ${b.name}. You\u2019ll take the seat when no run is in progress.`, null, 8000);
  });
}
// The covering judge's phone does the swap, once the course is between runs.
async function applyCovers() {
  for (const b of (ST.breaks || []).filter(x => x.status === 'covered' && x.coverUid === user?.uid)) {
    if (courseBusy(b.courseId) || ST.swapping === b.id) continue;
    ST.swapping = b.id;
    const s = seatDoc(b.courseId); if (s[b.seat]?.uid && s[b.seat].uid !== b.uid && s[b.seat].uid !== user.uid) { await db.set(`contests/${ST.cid}/breaks/${b.id}`, {status: 'cancelled'}); continue; }
    await takeSeat(b.courseId, b.seat, true);
    await db.set(`contests/${ST.cid}/breaks/${b.id}`, {status: 'done', doneAt: Date.now()});
    J = {courseId: b.courseId}; if (ST.tab === 'judge') { ST.drawn = null; judge(); }
  }
}

// ---------- shared clock ----------
// Every device times runs against the server's clock (measured once per sign-in), so two judges' timers and the TV agree.
let OFFSET = 0;
const now = () => Date.now() + OFFSET;
let CLOCK_RTT = null, clockT = null;
async function syncClock() {
  clearTimeout(clockT); if (!user) return;
  if (J.runId) { clockT = setTimeout(syncClock, 60e3); return; }   // never shift the clock under a run in progress
  try {
    const {o, rtt} = await db.clockOffset(user.uid);
    // Only trust a quick round trip; a slow one can't place the server's time within a second.
    if (rtt != null && rtt < 1500 && Math.abs(o) < 6 * 3600e3) { OFFSET = o; CLOCK_RTT = rtt; blog(`clock synced: ${o}ms off the server (round trip ${rtt}ms)`); clockT = setTimeout(syncClock, 10 * 60e3); }
    else { blog(`clock sync skipped: round trip ${rtt}ms too slow`); clockT = setTimeout(syncClock, 20e3); }
  } catch (e) { clockT = setTimeout(syncClock, 30e3); }
}

// ---------- partner card check ----------
// During a two-judge run, ask the server for the partner's card every few seconds and whenever the screen comes back.
// The live feed should deliver it on its own, but on iPhone it can stall for a minute after the phone sleeps or switches apps.
let pfBusy = false;
async function partnerFetch(why) {
  if (pfBusy || !user || !ST.c || ST.tab !== 'judge' || !TWO() || !J.runId || document.hidden || !navigator.onLine) return;
  const run = curRun(); if (!run || (run.state !== 'running' && !J.finishing)) return;
  const p = partnerOf(run.courseId); if (!p?.uid) return;
  pfBusy = true;
  try {
    const id = `${run.id}_${p.uid}`, got = await db.fresh(`contests/${ST.cid}/cards/${id}`), have = cardOf(run.id, p.uid);
    if (got && (!have || (got.ts || 0) > (have.ts || 0))) {
      blog(`partner card fetched (${why}): live feed was ${have ? Math.round(((got.ts || 0) - (have.ts || 0)) / 100) / 10 + 's' : 'a whole card'} behind`);
      ST.cards = [...(ST.cards || []).filter(c => c.id !== id), got];
      if (J.finishing) { ST.drawn = null; judge(); } else paintPartner();
    }
  } catch (e) {} finally { pfBusy = false; }
}
setInterval(() => partnerFetch('timer'), 3000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) partnerFetch('screen back'); });
addEventListener('online', () => partnerFetch('back online'));

// ---------- what the app was doing, for bug reports (ids and counts only, no names) ----------
function diagState() {
  const c = ST.c, co = J.courseId, run = co ? (ST.runs || []).find(r => r.courseId === co && (r.state === 'running' || r.state === 'called')) || (ST.runs || []).find(r => r.id === J.runId) : null;
  const s = co ? seatDoc(co) : {}, pt = co ? partnerOf(co) : null, card = x => x && {counts: x.counts, timedOut: x.timedOut, pointOut: x.pointOut, confirmed: x.confirmed, atFinish: !!x.atFinish, timeMs: x.timeMs ?? null, ageSec: x.ts ? Math.round((Date.now() - x.ts) / 100) / 10 : null};
  const role = !user ? 'visitor' : user.admin ? 'admin' : c && TEAM() ? roleOf(ST.c) : co && mySeat(co) ? 'judge (' + mySeat(co) + ' seat)' : (ST.unlocked || []).some(j => j.id === user.uid) ? 'standby judge' : 'signed-in';
  return {role, contest: ST.cid || null, tab: ST.tab || null, drawn: ST.drawn || null, twoJudge: c ? TWO() : null,
    course: co || null, seats: co ? {lead: s.lead?.uid ? (s.lead.uid === user?.uid ? 'me' : 'someone') : 'empty', second: s.second?.uid ? (s.second.uid === user?.uid ? 'me' : 'someone') : 'empty'} : null,
    run: run ? {id: run.id.slice(-6), state: run.state, startsInMs: run.startedAt ? run.startedAt - now() : null, stoppedMs: run.stoppedMs ?? null, pausedAt: run.pausedAt || null, pausedMs: run.pausedMs || 0} : null,
    judgeScreen: {runId: J.runId ? J.runId.slice(-6) : null, counts: J.counts || null, finishing: !!J.finishing, signing: !!J.signing, finalizing: !!J.finalizing, timedOut: !!J.timedOut, pointOut: !!J.pointOut, timeMs: J.timeMs ?? null},
    myCard: run && user ? card(cardOf(run.id, user.uid)) : null, partnerCard: run && pt?.uid ? card(cardOf(run.id, pt.uid)) : null,
    sync: {unsavedWrites: db.pending?.() ?? null, online: navigator.onLine, clockOffsetMs: Math.round(OFFSET), clockRoundTripMs: CLOCK_RTT, countdownActive: !!CD?.t},
    sound: actx ? actx.state : 'not started', wakeLock: !!wl, page: document.hidden ? 'background' : 'visible'};
}

// ---------- two-judge scoring ----------
const TWO = () => Number(ST.c?.judgesPerRun) === 2;
const seatDoc = co => (ST.seats || []).find(s => s.id === co) || {};
const mySeat = co => { const s = seatDoc(co); return s.lead?.uid && s.lead.uid === user?.uid ? 'lead' : s.second?.uid && s.second.uid === user?.uid ? 'second' : null; };
const partnerOf = co => { const s = seatDoc(co), m = mySeat(co); return m === 'lead' ? s.second : m === 'second' ? s.lead : null; };
const cardOf = (rid, uid) => uid ? (ST.cards || []).find(c => c.id === `${rid}_${uid}`) : null;
// The judge's own chosen name (My garage, else their registration), never just the Google account's name.
const jName = () => chosenName({profile: HELLO.uid === user?.uid ? HELLO : null, entry: ST.mine || ID().entryOf(user?.uid), authName: user?.name, email: user?.email});
const leadFirst = co => String(seatDoc(co).lead?.name || 'the lead judge').trim().split(/\s+/)[0];
const canRunClock = co => TWO() ? mySeat(co) === 'lead' : !!mySeat(co);
// Who owns a running clock (stop, pause, resume): the lead judge, or any judge when one judge scores alone. Same test as Stop.
const clockLead = co => !TWO() || mySeat(co) === 'lead';
// "2 time outs (1:05.0)" for a score or run that was paused, '' if it never was.
const pauseTxt = x => { const n = x?.pauses ?? x?.pauseLog?.length ?? 0; return n ? `${n} time out${n > 1 ? 's' : ''} (${fmtTime(Number(x.pausedMs) || 0)})` : ''; };
const seatsFull = co => { const s = seatDoc(co); return !!(s.lead?.uid && s.second?.uid); };
function cardSave(run, extra = {}, _now = false) {
  if (!run || !mySeat(run.courseId)) return;
  const write = () => db.set(`contests/${ST.cid}/cards/${run.id}_${user.uid}`, {runId: run.id, uid: user.uid, name: jName(), seat: mySeat(run.courseId), counts: {...J.counts}, taps: (J.taps || []).slice(-300), timedOut: !!J.timedOut, pointOut: !!J.pointOut, ts: Date.now(), confirmed: false, ...extra});
  // Written on every tap, not delayed: a background or locked phone may never run a delayed save.
  return write();
}
async function takeSeat(co, seat, force = false) {
  const s = seatDoc(co); if (!force && s[seat]?.uid && s[seat].uid !== user.uid) return toast('That seat was just taken.');
  jPick = null;
  for (const d of ST.seats || []) for (const k of ['lead', 'second']) if (d[k]?.uid === user.uid && !(d.id === co && k === seat)) await db.set(`contests/${ST.cid}/seats/${d.id}`, {[k]: null});
  await db.set(`contests/${ST.cid}/seats/${co}`, {[seat]: {uid: user.uid, name: jName()}});
}
function seatBar(co) {
  const s = seatDoc(co), m = mySeat(co), nm = x => x?.uid ? esc(x.name) + (x.uid === user.uid ? ' (you)' : '') : '<span class="muted">open</span>';
  const br = myBreak();
  return `<div class="seatbar">${TWO() ? `<span><b>Lead:</b> ${nm(s.lead)}</span><span><b>Second:</b> ${nm(s.second)}</span>` : `<span><b>Judge:</b> ${nm(s.lead)}</span>`}
  ${m ? (br ? '' : '<button class="btn sm" data-a="brkreq">Request a break</button>') + '<button class="btn sm" data-a="unseat">Leave seat</button>' : ST.judgeDoc ? (ST.judgeDoc.off ? '<span class="pill w">Off duty</span><button class="btn sm" data-a="duty" data-v="on">Back on duty</button>' : '<button class="btn sm" data-a="duty" data-v="off">Go off duty</button>') : ''}</div>` + ((ST.c.courses || []).find(x => x.id === co)?.map ? `<details class="card cmapj" ${ST.cmapOpen ? 'open' : ''}><summary><b>Course map</b> <span class="sub">${esc(gateCountText(ST.c.courses.find(x => x.id === co).map))}</span></summary>${courseMapSVG(ST.c.courses.find(x => x.id === co).map)}</details>` : '');
}
function seatPicker(co, head) {
  if (!TWO()) { const s = seatDoc(co);
    paint($('#tabbody'), head + standbyNote() + `<div class="course"><h3>Judge this course</h3>${s.lead?.uid ? `<p class="note">${esc(s.lead.name)} is judging this course.</p>` : `<button class="btn pri big" data-a="seat" data-s="lead">Take this course</button><p class="sub">Puts you on duty here, so you get relief alerts and can call for a break.</p>`}</div>`); return; }
  const s = seatDoc(co), btn = (k, l, d) => s[k]?.uid ? `<button class="btn big" disabled>${l}: ${esc(s[k].name)}</button>` : `<button class="btn pri big" data-a="seat" data-s="${k}">Take the ${l.toLowerCase()} seat</button><p class="sub">${d}</p>`;
  paint($('#tabbody'), head + standbyNote() + `<div class="course"><h3>Pick your seat</h3><p class="sub">This course uses two judges. Both keep their own scorecard and must agree before a score is final.</p>
  ${btn('lead', 'Lead judge', 'Starts the run and stops the official clock.')}${btn('second', 'Second judge', 'Scores alongside the lead and checks their numbers.')}
  ${s.lead?.uid && s.second?.uid ? '<p class="note">Both seats are taken. An organizer can clear them in Run control.</p>' : ''}</div>`);
}
function paintPartner() {
  const run = curRun(); if (!run || !TWO()) return;
  const p = partnerOf(run.courseId), pc = cardOf(run.id, p?.uid) || (p?.uid ? {counts: {}, timedOut: false} : null), btns = ST.c.scoreButtons || [], cmp = compareCards(btns, {counts: J.counts, timedOut: J.timedOut}, pc);
  cmp.lines.forEach(l => { const el = $('#pn_' + l.id); if (!el) return; el.className = 'pc ' + (l.partner === null ? '' : l.match ? 'ok' : 'bad');
    el.textContent = l.partner === null ? (p?.uid ? `${p.name}: waiting` : 'No partner yet') : `${p.name}: ${l.partner} ${l.match ? '\u2713' : '\u26a0'}`; });
}
// Where two judges' counts split: each judge's taps on a button, with the times; taps the other judge has no match
// for within 5 seconds are marked, since that's usually the one to talk about.
function splitHTML(bid, mine, theirs, pname) {
  const tp = list => (list || []).filter(x => x.b === bid && x.t != null), a = tp(mine), b = tp(theirs);
  if (!a.length && !b.length) return '';
  const net = list => { const out = []; list.forEach(x => { if (x.d > 0) out.push({...x}); else { const i = out.length - 1; if (i >= 0) out.splice(i, 1); } }); return out; };   // a minus undoes the latest plus
  const A = net(a), B = net(b), used = new Set();
  A.forEach(x => { const j = B.findIndex((y, k) => !used.has(k) && Math.abs(y.t - x.t) <= 5000); if (j >= 0) { used.add(j); x.m = true; B[j].m = true; } });
  const fmt = l => l.map(x => `<span class="${x.m ? '' : 'odd'}">${fmtTime(x.t).replace(/\.\d$/, '')}</span>`).join(' ') || '<span class="muted">none</span>';
  return `<div class="splitrow"><div><span class="sub">You:</span> ${fmt(A)}</div><div><span class="sub">${esc(pname)}:</span> ${fmt(B)}</div></div>`;
}
function compareView(run, head) {
  if (J.finalizing === run.id) { paint($('#tabbody'), head + '<div class="course"><p class="note">Saving the score\u2026</p></div>'); return; }
  { const s = seatDoc(run.courseId), btns = ST.c.scoreButtons || [], L = cardOf(run.id, s.lead?.uid), S2 = cardOf(run.id, s.second?.uid);
    if (canFinalize(btns, L, S2)) {
      if (mySeat(run.courseId) === 'lead') return signView(run, head, {counts: L.counts, timedOut: L.timedOut, timeMs: L.timeMs, pointOut: L.pointOut || S2.pointOut});
      paint($('#tabbody'), head + `<div class="course"><div class="now">${esc(run.display)}</div><p class="note">Both cards match. The driver now signs on <b>${esc(s.lead.name)}</b>\u2019s screen to finish the run.</p><button class="btn" data-a="junconf">Change my numbers</button></div>`); return;
    } }
  const c = ST.c, btns = c.scoreButtons || [], seat = mySeat(run.courseId), p = partnerOf(run.courseId), pc = cardOf(run.id, p?.uid) || (p?.uid ? {counts: {}, timedOut: false} : null), mine = cardOf(run.id, user.uid);
  const lead = cardOf(run.id, seatDoc(run.courseId).lead?.uid), tLead = seat === 'lead' ? J.timeMs : lead?.timeMs;
  const cmp = compareCards(btns, {counts: J.counts, timedOut: J.timedOut}, pc), sigNow = cardSig(btns, J.counts, J.timedOut);
  const iConf = !!(mine?.confirmed && mine.sig === sigNow), pConf = !!(pc?.confirmed && pc.sig === cardSig(btns, pc.counts, pc.timedOut));
  const total = calcTotal({...rulesOf(), buttons: btns, counts: J.counts, timedOut: J.timedOut, pointOut: !!J.pointOut}).total, diff = cmp.lines.filter(l => l.match === false).length + (cmp.timedOut.match === false ? 1 : 0);
  const mark = m => m === null ? '<span class="muted">\u2026</span>' : m ? '<span class="okm">\u2713</span>' : '<span class="badm">\u26a0</span>';
  const status = !pc ? 'Your partner left their seat.' : !pc.atFinish && !pc.confirmed && diff ? `${esc(p.name)} is still scoring. Their counts so far are shown.` : diff ? `<b>${diff} line${diff > 1 ? 's differ' : ' differs'}.</b> Talk it over and fix your own card until everything matches.` : 'Your cards match.';
  paint($('#tabbody'), head + seatBar(run.courseId) + `<div class="course"><div class="now">${esc(run.display)}</div><div class="sub">${esc((c.classes.find(k => k.id === run.classId) || {}).name || '')}</div>
  ${J.pointOut ? `<div class="note out"><b>POINT OUT</b> at ${c.pointOut} points on your card.</div>` : ''}
  <h2>Compare cards</h2><div class="cmp"><div class="cmph"><span></span><span>You</span><span>${esc(p?.name || 'Partner')}</span><span></span></div>
  ${cmp.lines.map(l => (l.match === false && pc ? '<div class="splitwrap">' : '') + `<div class="cmpr ${l.match === false ? 'bad' : ''}"><span>${esc(l.label)}</span><span class="step"><button data-a="cm" data-b="${l.id}" ${iConf ? 'disabled' : ''}>\u2212</button><b>${l.mine}</b><button data-a="cp" data-b="${l.id}" ${iConf ? 'disabled' : ''}>+</button></span><b>${l.partner ?? '\u2014'}</b>${mark(l.match)}</div>` + (l.match === false && pc ? splitHTML(l.id, J.taps, pc.taps, p?.name || 'Partner') + '</div>' : '')).join('')}
  <div class="cmpr ${cmp.timedOut.match === false ? 'bad' : ''}"><span>Ran out of time (${toLabel(c)})</span><span><input type="checkbox" data-a="jto" ${J.timedOut ? 'checked' : ''} ${iConf ? 'disabled' : ''} aria-label="Ran out of time"></span><b>${cmp.timedOut.partner === null ? '\u2014' : cmp.timedOut.partner ? 'Yes' : 'No'}</b>${mark(cmp.timedOut.match)}</div></div>
  <div class="row" style="justify-content:space-between;margin-top:10px"><span>Official time <span class="sub">(lead judge)</span></span><b>${tLead != null ? fmtTime(tLead) : '<span class="muted">waiting for the lead to stop the clock</span>'}</b></div>${pauseTxt(run) ? `<div class="sub" style="text-align:right">Clock paused: ${pauseTxt(run)}</div>` : ''}
  <div class="row" style="justify-content:space-between"><b>Total</b><b class="now">${total}</b></div>
  <p class="cmpst">${status}</p>
  ${iConf ? `<div class="note">You confirmed. ${pConf ? 'Saving\u2026' : `Waiting for ${esc(p?.name || 'your partner')} to confirm\u2026`}</div><button class="btn" data-a="junconf">Change my numbers</button>`
    : `<button class="btn ok big" data-a="jconf" ${cmp.allMatch && tLead != null ? '' : 'disabled'}>Confirm score</button>${seat === 'lead' && tLead == null ? '' : ''}<p>${J.pointOut ? '<button class="btn" data-a="jundo">Undo last tap</button> ' : ''}<button class="btn" data-a="jback">Back to scoring</button></p>`}</div>`);
}
// ---------- driver signature ----------
// Shown on the lead judge's screen (or the only judge's) once the score is agreed. Drivers who registered as additional
// drivers 13 and under have a parent or guardian sign instead, so no child's signature is collected.
function signView(run, head, sc) {
  const c = ST.c, btns = c.scoreButtons || [], t = calcTotal({...rulesOf(), buttons: btns, counts: sc.counts, timedOut: sc.timedOut, pointOut: !!sc.pointOut}), guardian = run.kid != null && run.kid !== '';
  if (J.signing === run.id && $('#sigpad')) return;
  J.signing = run.id; ST.drawn = 'judge';
  $('#tabbody').innerHTML = head + `<div class="course sign"><div class="sub">${esc((c.classes.find(k => k.id === run.classId) || {}).name || '')}</div><div class="now">${esc(run.display)}</div>
  <div class="sumbox">${btns.map(b => `<div><span>${esc(b.label)}</span><b>${sc.counts?.[b.id] || 0}</b></div>`).join('')}${sc.timedOut ? `<div><span>Ran out of time</span><b>+${c.timePenalty || 0}</b></div>` : ''}${sc.pointOut ? '<div><span>Point out</span><b>yes</b></div>' : ''}
  <div class="tot"><span>Total</span><b>${t.total} pt${t.total === 1 ? "" : "s"}</b></div><div><span>Time</span><b>${fmtTime(sc.timeMs)}</b></div></div>
  <h2>${guardian ? 'Parent or guardian, please sign' : 'Driver, please sign'}</h2><p class="sub">${guardian ? 'Signing for this young driver confirms' : 'Signing confirms'} you have seen this score.</p>
  <div class="padwrap"><canvas id="sigpad" aria-label="Signature pad: sign with your finger"></canvas><span class="padline">Sign here</span></div>
  <div class="row"><button class="btn" data-a="sigclear">Clear</button><button class="btn ok big grow" data-a="sigdone" disabled>Done: submit score</button></div>
  <p class="row" style="justify-content:space-between;margin-top:18px"><button class="btn sm" data-a="sigback">Back</button><button class="btn sm warn" data-a="signone">Driver can\u2019t sign</button></p></div>`;
  sigPad($('#sigpad'));
}
function sigPad(cv) {
  const dpr = Math.max(1, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr;
  const x = cv.getContext('2d'); x.scale(dpr, dpr); x.lineWidth = 3; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#111';
  let down = false, last = null; J.sigInk = 0;
  const pt = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.onpointerdown = e => { e.preventDefault(); cv.setPointerCapture(e.pointerId); down = true; last = pt(e); x.beginPath(); x.arc(last[0], last[1], 1.4, 0, 7); x.fill(); };
  cv.onpointermove = e => { if (!down) return; const p = pt(e); x.beginPath(); x.moveTo(...last); x.lineTo(...p); x.stroke(); J.sigInk += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p;
    const d = $('[data-a=sigdone]'); if (d && J.sigInk > 40) d.disabled = false; };
  cv.onpointerup = cv.onpointercancel = () => { down = false; };
}
function sigImage() {   // small, white-background PNG so it stays light to store
  const cv = $('#sigpad'), out = document.createElement('canvas'), w = 420, h = Math.round(420 * cv.height / cv.width);
  out.width = w; out.height = h; const x = out.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(cv, 0, 0, w, h); return out.toDataURL('image/png');
}
async function finishSigned(signed) {
  const run = curRun(); if (!run) return;
  const sign = signed ? {signed: true, signer: run.kid != null && run.kid !== '' ? 'guardian' : 'driver'} : {signed: false, signer: ''};
  if (signed) await db.setQuiet(`contests/${ST.cid}/sigs/${run.id}`, {runId: run.id, img: sigImage(), signer: sign.signer, by: user.uid, ts: Date.now()}, false);
  J.signing = null;
  if (TWO()) { await tryFinalize(run, sign); judge(); return; }
  clearTimeout(wt); await db.set(`contests/${ST.cid}/scores/${run.id}`, {...scoreDoc(run, 'final'), ...sign}); audit(run.id, 'final', null, scoreDoc(run, 'final')); await db.set(`contests/${ST.cid}/runs/${run.id}`, {state: 'done', finishedAt: Date.now()}); submitChime(); J = {courseId: J.courseId}; judge();
}
async function tryFinalize(run, sign = {}) {
  if (!run || !TWO() || run.state === 'done' || J.finalizing === run.id) return;
  const s = seatDoc(run.courseId), btns = ST.c.scoreButtons || [], L = cardOf(run.id, s.lead?.uid), S2 = cardOf(run.id, s.second?.uid);
  if (!canFinalize(btns, L, S2) || ST.scores.find(x => x.id === run.id)?.status === 'final') return;
  J.finalizing = run.id;
  const t = calcTotal({...rulesOf(), buttons: btns, counts: L.counts, timedOut: L.timedOut, pointOut: !!(L.pointOut || S2.pointOut)});
  const disagreed = cardSig(btns, L.atFinish || L.counts, L.timedOut) !== cardSig(btns, S2.atFinish || S2.counts, S2.timedOut);
  const jd = x => ({seat: x.seat, uid: x.uid, name: x.name, atFinish: x.atFinish || x.counts});
  await db.setQuiet(`contests/${ST.cid}/scores/${run.id}`, {runId: run.id, classId: run.classId, courseId: run.courseId, display: run.display, carNumber: run.carNumber || '', counts: L.counts, marks: runMarks(L.counts, L.taps, S2.taps), base: t.base, penalty: t.penalty, total: t.total,
    timedOut: !!L.timedOut, pointOut: !!(L.pointOut || S2.pointOut), timeMs: L.timeMs, pauses: (run.pauseLog || []).length, pausedMs: Number(run.pausedMs) || 0, status: 'final', twoJudge: true, disagreed, judges: [jd(L), jd(S2)], judgeUid: L.uid, judgeName: `${L.name} & ${S2.name}`, ts: Date.now(), ...sign}, false);
  await db.setQuiet(`contests/${ST.cid}/runs/${run.id}`, {state: 'done', finishedAt: Date.now()});
  audit(run.id, 'final', null, {total: t.total, timeMs: L.timeMs, counts: L.counts, timedOut: !!L.timedOut, pointOut: !!(L.pointOut || S2.pointOut), status: 'final', display: run.display, classId: run.classId});
}
function judge() {
  const c = ST.c, body = $('#tabbody'); clearInterval(tmr); body.classList.add('judgev');
  if (!(STAFF() || ST.judgeDoc)) {
    paint(body, `<div class="card"><h3>Judge sign-in</h3><p class="sub">Enter the judge PIN from the contest organizer.</p><div class="row"><input type="text" id="pinin" inputmode="numeric" autocomplete="off" class="grow" placeholder="PIN"><button class="btn pri" data-a="pin">Unlock</button></div><div id="pinmsg" class="note" hidden></div></div>`); return;
  }
  const courses = c.courses || [];
  { const want = jPick || dutyCourse(user.uid); if (want && courses.find(x => x.id === want) && want !== J.courseId && !J.runId) J = {courseId: want}; }
  if (!courses.find(x => x.id === J.courseId)) J.courseId = courses[0]?.id;
  const {q} = queueNow(), o = q.courses[J.courseId] || {onDeck: []}, run = o.running || o.called, cls = id => (c.classes.find(k => k.id === id) || {}).name || '';
  const dc = dutyCourse(user.uid), pend = db.pending();
  const sync = !navigator.onLine ? '<span class="sync off">Offline: saving on this phone</span>' : pend ? `<span class="sync busy">Saving ${pend}\u2026</span>` : '<span class="sync ok">\u2713 Synced</span>';
  let head = `<div class="syncrow" id="syncrow">${sync}</div><div class="tabs">${courses.map(co => `<button class="tab ${co.id === J.courseId ? 'on' : ''}" data-a="jc" data-c="${co.id}">${esc(co.name)}${co.id === dc ? ' \u2022' : ''}</button>`).join('')}</div>`
    + (dc && dc !== J.courseId ? `<p class="note">You\u2019re assigned to <b>${esc(courses.find(x => x.id === dc)?.name || '')}</b>. <button class="btn sm" data-a="jc" data-c="${dc}">Go there</button></p>` : '') + breakNote();
  if (!run && !J.runId) head += `<div class="row jtools"><a class="btn sm" href="#/c/${ST.cid}/check">Device check</a><a class="btn sm" href="#/c/${ST.cid}/practice">Practice run</a></div>`;
  const two = TWO();
  if (J.finishing && J.runId) { const prev = ST.runs.find(r => r.id === J.runId); if (prev?.state === 'done') { submitChime(); J = {courseId: J.courseId}; } }
  if (!mySeat(J.courseId)) return seatPicker(J.courseId, head);
  if (!run || run.state === 'called') head += seatBar(J.courseId);
  if (two) {
    if (!seatsFull(J.courseId) && (!run || run.state === 'called')) { paint(body, head + `<div class="course"><p class="note">Waiting for a second judge to take a seat on this course. Runs can\u2019t start until both seats are filled.</p></div>`); return; }
  }
  if (!run) {
    const nx = o.onDeck[0];
    paint(body, head + `<div class="course"><div class="muted">No one is at the line.</div>${nx ? `<p>Next up: <b>${esc(nx.display)}</b> <span class="sub">${esc(cls(nx.classId))}</span></p><button class="btn pri big" data-a="st" data-j="1" data-r="${nx.id}" data-v="called">Call ${esc(nx.display)}</button>` : '<p class="muted">Nobody is ready. Check-in and tech must be done first.</p>'}</div>`); return;
  }
  if (run.state === 'called') {
    paint(body, head + `<div class="course"><div class="sub">At the line</div><div class="now">${esc(run.display)}</div><div class="sub">${esc(cls(run.classId))}</div>${canRunClock(run.courseId) ? `<p><button class="btn ok big" data-a="jstart" data-r="${run.id}">Start run and timer</button> <button class="btn warn" data-a="st" data-j="1" data-r="${run.id}" data-v="back">No-show</button></p>` : `<p class="note">Waiting on ${esc(leadFirst(run.courseId))} to start the run. Your screen will count down with theirs.</p>`}</div>`); return;
  }
  if (run.state === 'running' && run.startedAt > now()) { J = {courseId: J.courseId}; return countdownView(run, head); }
  if (CD.t) { clearInterval(CD.t); CD = {}; }
  if (J.runId !== run.id) { const ex = ST.scores.find(s => s.id === run.id), mc = two && cardOf(run.id, user.uid);
    J = mc ? {courseId: J.courseId, runId: run.id, counts: {...mc.counts}, taps: [...(mc.taps || [])], timedOut: !!mc.timedOut, pointOut: !!mc.pointOut, timeMs: mc.timeMs ?? null, finishing: !!mc.atFinish}
      : {courseId: J.courseId, runId: run.id, counts: ex?.status === 'live' && !two ? {...ex.counts} : {}, taps: ex?.status === 'live' && !two ? (ex.marks || []).map(m => ({...m, d: 1})) : [], timedOut: !two && !!(ex?.timedOut), finishing: false}; }
  if (two && J.finishing) return compareView(run, head);
  if (!two && J.finishing && J.signing === run.id) return signView(run, head, {counts: J.counts, timedOut: J.timedOut, timeMs: J.timeMs, pointOut: J.pointOut});
  const limit = (c.timeLimitSec || 180) * 1000;
  const tot = () => calcTotal({...rulesOf(), buttons: c.scoreButtons || [], counts: J.counts, timedOut: J.timedOut, pointOut: !!J.pointOut});
  if (J.finishing) {
    const t = tot();
    paint(body, head + `<div class="course"><div class="now">${esc(run.display)}</div><div class="sub">${esc(cls(run.classId))}</div>
    ${J.pointOut ? `<div class="note out"><b>POINT OUT</b> at ${ST.c.pointOut} penalty points. The run is stopped${ST.c.dnfScore != null && ST.c.dnfScore !== '' ? ` and scored as a DNF: ${ST.c.dnfScore} plus gate progress` : ''}.</div>` : ''}<h2>Confirm score</h2>${(c.scoreButtons || []).map(b => `<div class="row" style="justify-content:space-between"><span>${esc(b.label)} × ${J.counts[b.id] || 0}</span><b>${(J.counts[b.id] || 0) * b.pts}</b></div>`).join('')}
    <label class="f jto"><input type="checkbox" data-a="jto" ${J.timedOut ? 'checked' : ''}> Did not finish in time (${toLabel(c)})</label>
    <div class="row" style="justify-content:space-between"><b>Total</b><b class="now">${t.total}</b></div><div class="sub">Time ${fmtTime(J.timeMs)}${pauseTxt(run) ? ` \u00b7 clock paused: ${pauseTxt(run)}` : ''}</div>
    <p><button class="btn ok big" data-a="jsubmit">Next: driver signs</button> ${J.pointOut ? '<button class="btn" data-a="jundo">Undo last tap</button>' : '<button class="btn" data-a="jback">Back</button>'}</p></div>`); return;
  }
  // The live scorecard fills the phone screen with nothing to scroll: the page header and tabs step aside (Menu brings
  // them back) and the scoring rows share whatever height is left, however many buttons the ruleset has.
  const btns = c.scoreButtons || [];
  paint(body, head + `<div class="course jl ${ST.jchrome ? 'jlmenu' : ''}" style="--n:${Math.max(1, btns.length)}"><div class="jlhead"><div class="jlwho"><div class="sub">${esc(cls(run.classId))}</div><div class="now">${esc(run.display)}</div></div>
  <div class="timer" id="tm">--:--</div><div class="jlbtns"><button class="btn sm jlmenu-b" data-a="jchrome" aria-pressed="${ST.jchrome ? 'true' : 'false'}">${ST.jchrome ? 'Hide menu' : 'Menu'}</button>${clockLead(run.courseId) ? `<button class="btn sm jlpause" id="pausebtn" data-a="jpause">Pause</button>` : ''}</div></div>
  <p class="note" id="stopnote" hidden>The lead judge stopped the clock. Finish your card, then compare.</p>
  <p class="note" id="pausenote" hidden>${clockLead(run.courseId) ? 'Clock paused for a time out. Taps still count. Tap Resume to restart it.' : `Clock paused by ${esc(leadFirst(run.courseId))} for a time out.`}</p>
  <div class="jlrows">${btns.map(b => `<div class="jlrow"><div class="jllbl"><b>${esc(b.label)}</b><div class="jlmeta"><span class="sub">${b.pts >= 0 ? '+' : ''}${b.pts} per tap</span>${two ? `<span class="pc" id="pn_${b.id}"></span>` : ''}</div></div><span class="step"><button class="jb" data-a="jm" data-b="${b.id}" aria-label="Remove one ${esc(b.label)}">−</button><b class="jln" id="n_${b.id}">${J.counts[b.id] || 0}</b><button class="jb plus" data-a="jp" data-b="${b.id}" aria-label="Add one ${esc(b.label)}">+</button></span></div>`).join('')}</div>
  <div class="jlfoot"><div class="jlscore"><span>Score</span><b class="now" id="tot">${tot().total}</b></div><button class="btn pri big" data-a="jfinish">${two ? (mySeat(run.courseId) === 'lead' ? 'Stop clock &amp; compare' : 'Finish &amp; compare') : 'Finish run'}</button></div>
  <p class="jvoidrow">${myBreak() ? '' : '<button class="btn sm" data-a="brkreq">Request a break</button> '}<button class="btn sm warn" data-a="jvoid" data-r="${run.id}">Void / restart</button></p></div>`);
  const tick = () => {
    if (two) paintPartner();
    const live = ST.runs.find(r => r.id === run.id) || run, stopped = live.stoppedMs != null, paused = !stopped && !!live.pausedAt;
    const el = stopped ? live.stoppedMs : runElapsed(live, now()), rem = limit - el, s = Math.max(0, Math.ceil(rem / 1000)), tm = $('#tm'); if (!tm) return;
    { const n = $('#stopnote'); if (n) n.hidden = !stopped; const pn = $('#pausenote'), pb = $('#pausebtn'); if (pn) pn.hidden = !paused;
      if (pb) { pb.hidden = stopped; pb.dataset.a = paused ? 'jresume' : 'jpause'; pb.textContent = paused ? 'Resume' : 'Pause'; pb.className = paused ? 'btn sm ok jlpause' : 'btn sm jlpause'; }
      // Every judge screen hears the pause and the resume, whoever pressed it (not on first draw).
      const pk = live.pausedAt || null; if (J.seenPause !== undefined && J.seenPause !== pk) (pk ? pauseSnd : resumeSnd)(); J.seenPause = pk; }
    if (stopped) { tm.textContent = fmtTime(live.stoppedMs); tm.style.color = 'var(--moss)'; return; }
    if (paused) { tm.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; tm.style.color = 'var(--acc)'; return; }
    if (J.lastS !== s) { J.lastS = s; if (rem > 0 && (s === 30 || s === 10)) doubleBeep(); else if (rem > 0 && s < 10 && s > 0) warnTick(); else if (rem <= 0 && !J.buzzed) { J.buzzed = true; buzzerEnd(); } }
    tm.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; tm.style.color = rem < 15000 ? 'var(--warn)' : '';
    if (rem <= 0 && !J.timedOut) { J.timedOut = true; $('#tot').textContent = tot().total; liveSave(run); }
  };
  tick(); tmr = setInterval(tick, 250);
}

// ---------- drag to reorder scoring buttons (setup) ----------
// Pointer events, so it works with a mouse, a trackpad and a finger. Arrow keys on a handle also move it.
function moveBtn(from, to) {
  const a = D.scoreButtons; if (to < 0 || to >= a.length || from === to) return;
  a.splice(to, 0, a.splice(from, 1)[0]); setup(); document.querySelector(`[data-grip="${to}"]`)?.focus();
}
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'scode') { e.preventDefault(); document.querySelector('[data-a=scode]')?.click(); return; } const g = e.target.closest?.('[data-grip]'); if (!g || !D) return;
  const i = Number(g.dataset.grip); if (e.key === 'ArrowUp') { e.preventDefault(); moveBtn(i, i - 1); } else if (e.key === 'ArrowDown') { e.preventDefault(); moveBtn(i, i + 1); } });
document.addEventListener('pointerdown', e => {
  const g = e.target.closest?.('[data-grip]'); if (!g || !D) return;
  e.preventDefault(); const box = $('#sbrows'), row = g.closest('.sbrow'), from = Number(row.dataset.i);
  row.classList.add('dragging'); document.body.classList.add('nosel');
  const mv = ev => { const rows = [...box.querySelectorAll('.sbrow:not(.dragging)')], after = rows.find(r => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
    box.insertBefore(row, after || null); };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); row.classList.remove('dragging'); document.body.classList.remove('nosel');
    const to = [...box.querySelectorAll('.sbrow')].indexOf(row); if (to !== from) moveBtn(from, to); else setup(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});

document.addEventListener('toggle', e => { const d = e.target; if (d.classList?.contains('drv')) ST.drvOpen = {...(ST.drvOpen || {}), [d.dataset.id]: d.open}; }, true);

// ---------- toast with optional undo ----------
let toastT = null;
function toast(msg, undo, ms = 7000) {
  let el = $('#toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button class="btn sm" id="toastundo">Undo</button>' : ''}<button class="tx" aria-label="Dismiss">\u2715</button>`;
  el.hidden = false; el.classList.add('show'); clearTimeout(toastT);
  const close = () => { el.classList.remove('show'); el.hidden = true; };
  el.querySelector('.tx').onclick = close;
  if (undo) el.querySelector('#toastundo').onclick = async () => { close(); try { await undo(); undoBloop(); toast('Undone.', null, 2500); } catch (e) { toast('Could not undo: ' + e.message); } };
  toastT = setTimeout(close, ms);
}
const snapSeat = co => { const {id, ...r} = seatDoc(co); return {lead: r.lead || null, second: r.second || null}; };
const strip = d => { const {id, ...rest} = d || {}; return rest; };
const snapDocs = paths => paths.map(p => { const id = p.split('/').pop(), col = p.split('/').slice(-2, -1)[0], d = (col === 'runs' ? ST.runs : col === 'scores' ? ST.scores : ST.entries).find(x => x.id === id); return [p, d ? strip(d) : null]; });
const restoreDocs = snap => Promise.all(snap.map(([p, d]) => d ? db.set(p, d, false) : db.del(p)));

// ---------- keep the screen on (judge and TV) ----------
let wl = null, wlWant = false;
async function wake(on) {
  wlWant = on;
  try { if (on && !wl && 'wakeLock' in navigator && document.visibilityState === 'visible') { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); }
    else if (!on && wl) { const w = wl; wl = null; await w.release(); } } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; if (wlWant) wake(true); if (ST.c && ST.tab === 'judge') { if (J.runId && !J.finishing) paintPartner(); else { ST.drawn = null; judge(); } } });

addEventListener('sb-sync', e => { const el = $('#syncrow'); if (!el) return; const n = e.detail;
  el.innerHTML = !navigator.onLine ? '<span class="sync off">Offline: saving on this phone</span>' : n ? `<span class="sync busy">Saving ${n}\u2026</span>` : '<span class="sync ok">\u2713 Synced</span>'; });
// ---------- connection banner ----------
function netBanner() {
  const n = $('#net'); if (!n) return;
  if (!navigator.onLine) { n.className = 'net off'; n.hidden = false; n.textContent = 'No signal. Keep going: scores and check-ins are saved on this device and will sync when you reconnect. Don\u2019t close this page.'; }
  else if (!n.hidden && n.classList.contains('off')) { n.className = 'net on'; n.textContent = 'Back online. Syncing your changes\u2026'; setTimeout(() => { if (navigator.onLine) n.hidden = true; }, 3500); }
}
addEventListener('online', netBanner); addEventListener('offline', netBanner);
// ---------- new version check ----------
// A page left open keeps running the code it loaded. Every minute (and when the page comes back) ask for the current build;
// if it changed, show a reload banner. It never reloads by itself, so a run in progress is never lost.
async function checkVersion() {
  try {
    const t = await (await fetch('build.js?v=' + Date.now(), {cache: 'no-store'})).text(), m = /BUILD = '([^']+)'/.exec(t);
    if (!m || m[1] === BUILD || $('#upd')) return;
    blog('new version available: ' + m[1]);
    const d = document.createElement('div'); d.id = 'upd'; d.className = 'net upd'; d.setAttribute('role', 'status');
    d.innerHTML = 'A new version of Switchback is ready. <button class="btn sm" data-a="reload">Reload now</button>' + (J.runId ? ' <span class="sub">(finish this run first)</span>' : '');
    document.body.prepend(d);
  } catch (e) {}
}
setInterval(checkVersion, 60e3); setTimeout(checkVersion, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });
document.addEventListener('click', e => { if (e.target.closest?.('[data-a=reload]')) location.reload(); });
addEventListener('sb-write-error', e => { const n = $('#net'); if (!n) return; n.className = 'net err'; n.hidden = false; n.textContent = 'A change could not be saved: ' + (e.detail?.code || e.detail?.message || 'unknown error') + '. Check you are still signed in, then try again.'; setTimeout(() => { n.hidden = true; }, 8000); });

// ---------- sounds ----------
const SK = 'sb_sound', sset = {master: true, vol: 0.8, judging: true, queue: true, checkin: true, results: true};
try { Object.assign(sset, JSON.parse(localStorage.getItem(SK) || '{}')); } catch (e) {}
const saveSnd = () => { try { localStorage.setItem(SK, JSON.stringify(sset)); } catch (e) {} };
// iPhone/iPad Safari needs three things before Web Audio makes a sound: the sound engine must be unlocked inside a
// real tap (touchend/click, not pointerdown), it must be told to play like media so the side silent switch doesn't mute
// it, and it must be resumed after the phone locks or switches apps.
// iPhones break the sound system after a while in memory: a phone call, Siri, another app's audio, a long lock or a
// notification "interrupts" it, and often it never really comes back: it says it's running but nothing plays (its
// clock stops moving). Closing the app fixed it because that made a new one. So: when the sound system is interrupted,
// stuck, or the page was away for a while, the next tap throws it away and makes a fresh one.
let actxBad = false, hiddenSince = 0;
function newCtx() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  try { actx?.close?.(); } catch (e) {}
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  actx = new AC(); master = null; actxBad = false; unlocked = false;
  actx.onstatechange = () => { if (actx.state === 'interrupted' || actx.state === 'closed') actxBad = true; };
  blog?.('sound: new audio context');
  return actx;
}
function audio() {
  try {
    if (!actx) newCtx(); if (!actx) return null;
    if (actx.state !== 'running') actx.resume().catch(() => { actxBad = true; });
    return actx;
  } catch (e) { return null; }
}
// Stuck check: a running context's clock must move. Done on each tap (cheap), so a dead one is replaced right away.
let lastProbe = 0;
function audioHealth() {
  if (!actx) return;
  if ((actxBad || (hiddenSince && Date.now() - hiddenSince > 30e3)) && !CD?.t) { hiddenSince = 0; newCtx(); return; }   // never mid-countdown
  if (Date.now() - lastProbe < 2000) return; lastProbe = Date.now();
  const t = actx.currentTime;
  setTimeout(() => { if (actx && actx.state === 'running' && actx.currentTime === t) { actxBad = true; blog?.('sound: audio clock stuck, will reset on next tap'); } }, 300);
}
let unlocked = false, silentEl = null;
function silentWav() {   // 0.1 s of silence, built here so no file is needed
  const n = 4410, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, t) => [...t].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 44100, true); v.setUint32(28, 88200, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([b], {type: 'audio/wav'}));
}
function unlockAudio() {
  audioHealth(); const a = audio(); if (!a) return;
  try { const src = a.createBufferSource(); src.buffer = a.createBuffer(1, 1, 22050); src.connect(a.destination); src.start(0); } catch (e) {}
  // Older iPhones (before iOS 17) ignore audioSession: a looping silent media clip switches them to "playback" so the silent switch doesn't mute the beeps.
  if (silentEl && silentEl.paused) silentEl.play().catch(() => {});
  if (!navigator.audioSession && /iP(hone|ad|od)|Macintosh.*Mobile/.test(navigator.userAgent) && !silentEl) {
    try { silentEl = new Audio(silentWav()); silentEl.loop = true; silentEl.setAttribute('playsinline', ''); silentEl.volume = 0.01; silentEl.play().catch(() => { silentEl = null; }); } catch (e) {}
  }
  if (a.state === 'running') unlocked = true;
}
['touchend', 'click', 'keydown'].forEach(t => document.addEventListener(t, unlockAudio, {capture: true, passive: true}));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hiddenSince = Date.now(); if (document.visibilityState === 'visible' && actx && actx.state !== 'running') actx.resume().catch(() => { actxBad = true; }); if (silentEl && document.visibilityState === 'visible') silentEl.play().catch(() => {}); });
// notes: [freq, startSec, durSec, volume, waveType, slideRatio]
// All sounds go through one booster: a gain stage that makes them about 3x louder, then a limiter so loud
// sounds don't distort. Low notes also get a quiet copy an octave up, because phone speakers can barely play low tones.
let master = null;
function out(a) {
  if (master && master.context === a) return master;
  const boost = a.createGain(), lim = a.createDynamicsCompressor();
  boost.gain.value = 3.2; lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12;
  boost.connect(lim); lim.connect(a.destination); master = boost; return master;
}
let OSC_CAPTURE = null;   // while set, every oscillator made is also listed here, so scheduled sounds can be cancelled
let FORCE = false;        // previews on the sound pack page play even if this device has sound switched off

// ---------- the competition's sound pack ----------
// competitions/{id}/sounds/{slot}: an uploaded clip (16-bit mono WAV) or a designed tone. Loaded with the event, so
// the clips are already on the phone and ready to be booked on the audio clock like the built-in beeps.
// An event can pick a saved set instead (contest.soundSet). If that set is deleted, it falls back to the competition pack.
let PACK = {}, packKey = null, packUnsubs = [];
const clipCache = new Map();   // slot -> {ts, ctx, buf}
function stopPack() { packUnsubs.forEach(u => u()); packUnsubs = []; packKey = null; PACK = {}; }
function followPack(compId, setId) {
  const key = compId + '|' + setId; if (key === packKey) return; stopPack(); packKey = key; clipCache.clear();
  let comp = {}, set = {}, setThere = false; const pick = () => { PACK = setId && setThere ? set : comp; };
  const toMap = l => Object.fromEntries((l || []).filter(d => slotOf(d.id)).map(d => [d.id, d]));
  if (compId) packUnsubs.push(db.watch(`competitions/${compId}/sounds`, l => { comp = toMap(l); pick(); }));
  if (setId) { packUnsubs.push(db.watch('soundsets/' + setId, d => { setThere = !!d; pick(); })); packUnsubs.push(db.watch(`soundsets/${setId}/sounds`, l => { set = toMap(l); pick(); })); }
}
function clipBuffer(slot, d, a) {
  const c = clipCache.get(slot); if (c && c.ts === d.ts && c.ctx === a) return c.buf;
  try { const w = parseWav(fromB64(d.wav)); if (!w || !w.data.length) return null;
    const buf = a.createBuffer(1, w.data.length, w.rate); buf.getChannelData(0).set(w.data); clipCache.set(slot, {ts: d.ts, ctx: a, buf}); return buf;
  } catch (e) { blog?.('sound: could not read the ' + slot + ' clip'); return null; }
}
function playDoc(slot, d, delay = 0) {
  const sl = slotOf(slot), cat = sl?.cat || 'judging', gain = Math.max(0, Math.min(2, Number(d.gain ?? 1)));
  if (!FORCE && (!sset.master || !sset[cat])) return true;
  if (d.kind === 'tone') { play(cat, mapsToNotes(d.notes).map(n => [n[0], n[1], n[2], n[3] * gain, n[4], n[5] || undefined]), delay); return true; }
  if (d.kind !== 'file') return false;
  const a = audio(); if (!a) return true; const buf = clipBuffer(slot, d, a); if (!buf) return false;
  const src = a.createBufferSource(), g = a.createGain(); src.buffer = buf; g.gain.value = 0.42 * gain * sset.vol;
  src.connect(g); g.connect(out(a)); src.start(a.currentTime + 0.005 + Math.max(0, delay)); OSC_CAPTURE?.push(src); return true;
}
const custom = (slot, delay = 0) => !!PACK[slot] && playDoc(slot, PACK[slot], delay);
// The sound pack page: play a slot as saved (doc), as the built-in (null), or a whole countdown. Returns a stop function.
const BUILTIN_FN = {cd: builtinLowP, go: d => builtinHigh(d), warn30: d => play('judging', [[880, d, 0.1, 0.28], [880, d + 0.16, 0.1, 0.28]]), tick: d => play('judging', [[1000, d, 0.05, 0.16, 'triangle']]),
  timeup: d => play('judging', [[220, d, 1.3, 0.35, 'sawtooth'], [110, d, 1.3, 0.25, 'square']]), pointout: () => builtinPointOut(), called: () => dingDong(), ondeck: () => onDeckChime()};
function builtinLowP(d) { builtinLow(d); }
let PREV = [];
function stopPreview() { PREV.forEach(o => { try { o.stop(); } catch (e) {} }); PREV = []; }
function previewSlot(slot, d, opt = {}) {
  unlockAudio(); stopPreview(); FORCE = true; OSC_CAPTURE = [];
  try {
    const one = (k, doc, at) => { if (doc) { if (!playDoc(k, doc, at)) BUILTIN_FN[k]?.(at); } else BUILTIN_FN[k]?.(at); };
    if (opt.countdown) { const docs = opt.docs || {}; [0, 1, 2].forEach(i => one('cd', docs.cd, 0.1 + i)); one('go', docs.go, 3.1); }
    else one(slot, d, 0.02);
  } finally { PREV = OSC_CAPTURE || []; OSC_CAPTURE = null; FORCE = false; }
}
function play(cat, notes, delay = 0) {
  if (!FORCE && (!sset.master || !sset[cat])) return; const a = audio(); if (!a) return; const t0 = a.currentTime + Math.max(0, delay), dest = out(a);
  const tone = (f, st, d, vol, type, slide) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, st); if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, st + d);
    g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(vol, st + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, st + d);
    o.connect(g); g.connect(dest); o.start(st); o.stop(st + d + 0.02); OSC_CAPTURE?.push(o);
  };
  notes.forEach(([f, t, d, v, type, slide]) => {
    const st = t0 + t, vol = Math.max(0.0002, (v || 0.25) * sset.vol);
    tone(f, st, d, vol, type, slide);
    if (f < 520) tone(f * 2, st, d, vol * 0.55, type, slide);
  });
}
const PENTA = [1760, 1976, 2349, 2637, 3136];
// A competition's sound pack replaces these. custom() plays the replacement and returns true, or returns false for the built-in.
const builtinLow = (delay = 0) => play('judging', [[440, 0, 0.16, 0.3]], delay);
const beepLow = (delay = 0) => custom('cd', delay) || builtinLow(delay);
// GO: a bright A major 9 chord (A, C#, E, G#, B), each note played by one square and two slightly detuned sawtooth
// voices so it cuts through outdoors. It holds for about half its length, then fades.
const beepHigh = (delay = 0) => custom('go', delay) || builtinHigh(delay);
const builtinHigh = (delay = 0) => {
  if (!FORCE && (!sset.master || !sset.judging)) return; const a = audio(); if (!a) return; const st = a.currentTime + 0.01 + Math.max(0, delay), d = 1.05, dest = out(a);
  [[880, 0.14], [1108.73, 0.11], [1318.51, 0.11], [1661.22, 0.09], [1975.53, 0.08]].forEach(([f, amp]) =>
    [['square', 1], ['sawtooth', 1.0035], ['sawtooth', 0.9965]].forEach(([type, det]) => {
      const o = a.createOscillator(), g = a.createGain(), v = Math.max(0.0002, amp * 0.6 * sset.vol);
      o.type = type; o.frequency.setValueAtTime(f * det, st);
      g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(v, st + 0.008); g.gain.setValueAtTime(v, st + d * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, st + d);
      o.connect(g); g.connect(dest); o.start(st); o.stop(st + d + 0.03); OSC_CAPTURE?.push(o);
    }));
};
const clink = (i, low) => { const f = PENTA[(i < 0 ? 0 : i) % PENTA.length] * (low ? 0.72 : 1); play('judging', [[f, 0, 0.09, 0.22, 'triangle'], [f * 1.5, 0, 0.07, 0.12]]); };
const builtinTick = () => play('judging', [[1000, 0, 0.05, 0.16, 'triangle']]);
const warnTick = () => custom('tick') || builtinTick();
const builtinWarn = () => play('judging', [[880, 0, 0.1, 0.28], [880, 0.16, 0.1, 0.28]]);
const doubleBeep = () => custom('warn30') || builtinWarn();
const builtinEnd = () => play('judging', [[220, 0, 1.3, 0.35, 'sawtooth'], [110, 0, 1.3, 0.25, 'square']]);
const buzzerEnd = () => custom('timeup') || builtinEnd();
const pointOutSnd = () => custom('pointout') || builtinPointOut();
const builtinPointOut = () => play('judging', [[180, 0, 0.5, 0.3, 'sawtooth', 0.6], [392, 0.55, 0.25, 0.28, 'triangle', 0.9], [330, 0.85, 0.25, 0.28, 'triangle', 0.9], [262, 1.15, 0.55, 0.28, 'triangle', 0.8]]);
const submitChime = () => play('judging', [[784, 0, 0.18, 0.25], [1047, 0.12, 0.35, 0.25]]);
const undoBloop = () => play('judging', [[500, 0, 0.16, 0.25, 'sine', 0.6]]);
const pauseSnd = () => play('judging', [[880, 0, 0.18, 0.5, 'triangle', 0.8], [587, 0.2, 0.3, 0.5, 'triangle', 0.8]]);    // down: clock held
const resumeSnd = () => play('judging', [[587, 0, 0.18, 0.5, 'triangle', 0.8], [880, 0.2, 0.3, 0.5, 'triangle', 0.8]]);   // up: clock running
const dingDong = () => play('queue', [[784, 0, 0.4, 0.3], [587, 0.4, 0.7, 0.3]]);
const onDeckChime = () => play('queue', [[660, 0, 0.3, 0.12]]);
const calledSnd = () => custom('called') || dingDong();
const deckSnd = () => custom('ondeck') || onDeckChime();
const thunk = () => play('queue', [[110, 0, 0.28, 0.4, 'sine', 0.5]]);
const reliefAlert = () => play('queue', [[988, 0, 0.12, 0.3, 'square'], [988, 0.2, 0.12, 0.3, 'square'], [988, 0.4, 0.12, 0.3, 'square']]);
const checkTick = () => play('checkin', [[1500, 0, 0.035, 0.14, 'triangle']]);
const presentTick = () => play('checkin', [[1900, 0, 0.04, 0.14, 'triangle'], [2400, 0.05, 0.04, 0.1, 'triangle']]);
const popNew = () => play('checkin', [[600, 0, 0.14, 0.2, 'sine', 1.7]]);
const leaderFanfare = () => play('results', [[523, 0, 0.12, 0.28, 'square'], [659, 0.12, 0.12, 0.28, 'square'], [784, 0.24, 0.12, 0.28, 'square'], [1047, 0.36, 0.45, 0.28, 'square']]);
const classSting = () => play('results', [[392, 0, 0.16, 0.3, 'triangle'], [523, 0.16, 0.16, 0.3, 'triangle'], [659, 0.32, 0.16, 0.3, 'triangle'], [784, 0.48, 0.16, 0.3, 'triangle'], [1047, 0.64, 0.8, 0.3, 'triangle']]);

function sndPanel() {
  const p = $('#snd'), cats = [['judging', 'Judging'], ['queue', 'Queue and run control'], ['checkin', 'Check-in and admin'], ['results', 'TV and results']];
  p.innerHTML = `<label class="f" style="margin-top:0"><input type="checkbox" data-sn="master" ${sset.master ? 'checked' : ''}> Sound on</label>
  <label class="f">Volume</label><input type="range" min="0" max="1" step="0.05" data-sn="vol" value="${sset.vol}" style="width:100%">
  <div style="margin-top:8px">${cats.map(([k, l]) => `<label style="display:block;margin:6px 0"><input type="checkbox" data-sn="${k}" ${sset[k] ? 'checked' : ''}> ${l}</label>`).join('')}</div>
  ${/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)) ? '<p class="sub">iPhone or iPad: tap Test sounds once to switch sound on, and use the side volume buttons. Sound only plays while this page is open on screen.</p>' : ''}
  <div class="row" style="margin-top:8px"><button class="btn sm" data-a="sndtest">Test sounds</button><button class="btn sm" data-a="sndpanel">Close</button></div>`;
  p.hidden = !p.hidden;
}
function runSounds(prev, now, tab) {
  now.forEach(r => { const p = prev[r.id]; if (!p) return;
    if (r.state === 'called' && p.state !== 'called' && ['judge', 'tv', 'run', 'live'].includes(tab)) calledSnd();
    if ((r.skips || 0) > (p.skips || 0) && ['run', 'tv', 'judge'].includes(tab)) thunk(); });
}
function resultSounds(tab) {
  if (!(ST.loaded?.runs && ST.loaded?.scores) || !ST.c) return;
  const leaders = {}, done = {};
  (ST.c.classes || []).forEach(k => { const rows = rankClass(ST.scores.filter(s => s.classId === k.id)); leaders[k.id] = rows[0]?.id || '';
    const rs = ST.runs.filter(r => r.classId === k.id); done[k.id] = rs.length > 0 && rows.length > 0 && rs.every(r => r.state === 'done'); });
  if (ST.prevLeaders && ['tv', 'results', 'live'].includes(tab)) {
    let fin = false, lead = false;
    for (const k in leaders) { if (leaders[k] && leaders[k] !== ST.prevLeaders[k]) lead = true; if (done[k] && !ST.prevDone[k]) fin = true; }
    ST.pFin = ST.pFin || fin; ST.pLead = ST.pLead || lead;
    if (ST.pFin || ST.pLead) { clearTimeout(ST.rsT); ST.rsT = setTimeout(() => { if (ST.pFin) classSting(); else if (ST.pLead) leaderFanfare(); ST.pFin = ST.pLead = false; }, 800); }
  }
  ST.prevLeaders = leaders; ST.prevDone = done;
}

// ---------- countdown, point out ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
// The starting judge writes GO three seconds from now (server time). Every screen watching that course, both judges
// and the TV, shows the same 3-2-1 and beeps, then times the run from that moment.
async function startCountdown(rid) {
  if (J.counting) return; audio(); J.counting = true;
  const two = TWO(), staff = STAFF(), rr = ST.runs.find(r => r.id === rid) || {}, co = rr.courseId || (ST.c.classes.find(k => k.id === rr.classId) || {}).courseId || 'none';
  let res;
  try {
    // Checked on the server at the moment of the tap: the run must still be waiting at the line, and in two-judge mode only the lead can start it.
    res = await db.guarded([`contests/${ST.cid}/runs/${rid}`, `contests/${ST.cid}/seats/${co}`], ([run, seats]) => {
      if (!run) return 'gone';
      if (run.state !== 'called') return 'already';
      if (two && seats?.lead?.uid !== user.uid && !(staff && !seats?.lead?.uid)) return 'notlead';
      return {state: 'running', startedAt: now() + 3000, stoppedMs: null, pausedAt: null, pausedMs: 0, pauseLog: [], startedBy: user.uid};
    });
  } catch (e) { res = 'error'; } finally { J.counting = false; }
  if (res !== true) toast({already: 'This run was already started.', notlead: `Only ${leadFirst(co)}, the lead judge, can start this run.`, gone: 'That run is no longer at the line.', error: 'Could not start the run. Check the connection and try again.'}[res] || 'Could not start the run.');
  ST.drawn = null; if (ST.tab === 'judge') judge(); else draw(ST.tab);
}
let CD = {};
function stopCdSounds() { (CD.snd || []).forEach(o => { try { o.stop(); } catch (e) {} }); if (CD) CD.snd = []; }
function countdownView(run, head) {
  const body = $('#tabbody'), lead = canRunClock(run.courseId);
  if (CD.runId === run.id && CD.at === run.startedAt && $('#cdn')) return;   // already counting down: a data update mustn't restart it
  clearInterval(CD.t); stopCdSounds(); CD = {runId: run.id, at: run.startedAt}; let shown = null;
  // All the beeps are booked on the sound card's own clock right now, so they land exactly on each second
  // even if the screen is busy or the browser slows this window's timers (Safari does that to windows in the background).
  { const left0 = run.startedAt - now(); OSC_CAPTURE = [];
    for (let n = 3; n >= 1; n--) { const at = (left0 - n * 1000) / 1000; if (at > -0.3) beepLow(Math.max(0, at)); }
    if (left0 > -300) beepHigh(Math.max(0, left0 / 1000));
    CD.snd = OSC_CAPTURE; OSC_CAPTURE = null; }
  const step = () => {
    const live = ST.runs.find(r => r.id === run.id);
    if (!live || live.state !== 'running' || live.startedAt !== CD.at) { clearInterval(CD.t); stopCdSounds(); CD = {}; return; }   // cancelled on another screen
    const left = run.startedAt - now(), n = Math.ceil(left / 1000);
    if (left <= 0) { clearInterval(CD.t); shown = 0; const g = $('#cdn'); if (g) { g.textContent = 'GO!'; g.style.color = 'var(--moss)'; } setTimeout(() => { if (ST.tab === 'judge') { ST.drawn = 'judge'; judge(); } }, 400); return; }
    if (n !== shown) { shown = n; const g = $('#cdn'); if (g) g.textContent = n; }
  };
  body.innerHTML = head + `<div class="course" style="text-align:center"><div class="sub">${esc(run.display)} \u00b7 get ready</div><div class="timer" id="cdn" style="font-size:150px">${Math.max(1, Math.ceil((run.startedAt - now()) / 1000))}</div>
    ${lead ? `<button class="btn warn" data-a="cdcancel" data-r="${run.id}">Cancel</button>` : ''}</div>`;
  step(); CD.t = setInterval(step, 50);
}
const toLabel = c => c.timeoutRule === 'dnf' && c.dnfScore != null && c.dnfScore !== '' ? `DNF: ${c.dnfScore} plus progress` : `+${c.timePenalty || 0}`;
const rulesOf = (c = ST.c) => ({timePenalty: c?.timePenalty, dnfScore: c?.dnfScore ?? null, timeoutRule: c?.timeoutRule || 'penalty'});
function checkPointOut() {
  const c = ST.c, thr = Number(c.pointOut) || 0; if (!thr || J.finishing) return false;
  const t = calcTotal({...rulesOf(), buttons: c.scoreButtons || [], counts: J.counts, timedOut: J.timedOut, pointOut: !!J.pointOut}); if (t.penaltyPts < thr) return false;
  const r = curRun(); if (!r) return false;
  J.timeMs = Math.min(runElapsed(r, now()), (c.timeLimitSec || 180) * 1000); J.finishing = true; J.pointOut = true;
  // The clock owner's point out stops the run clock on every screen (the solo judge's didn't: their TV kept counting).
  pointOutSnd(); liveSave(r); if (!clockLead(r.courseId)) J.timeMs = null; if (J.timeMs != null) db.set(`contests/${ST.cid}/runs/${r.id}`, {stoppedMs: J.timeMs, ...endPause(r, now())});
  if (TWO()) cardSave(r, {atFinish: {...J.counts}, ...(J.timeMs != null ? {timeMs: J.timeMs} : {})}, true); judge(); return true;
}
// Leave the confirm/compare screen and go back to live scoring. If the clock owner had stopped the clock (Stop, or a
// point out), it restarts from the time it stopped at. The minutes spent on the confirm screen don't count: they go
// into pausedMs, like a time out, but aren't logged as one. (Before, the clock stayed frozen on the stop time.)
function backToScoring() {
  const r = curRun(), lead = r && clockLead(r.courseId); J.finishing = false; J.pointOut = false;
  if (lead && r.stoppedMs != null) db.set(`contests/${ST.cid}/runs/${r.id}`, {stoppedMs: null, pausedAt: null, pausedMs: Math.max(0, now() - Number(r.startedAt) - Number(r.stoppedMs))});
  if (lead) J.timeMs = null;
  if (TWO() && r) cardSave(r, {atFinish: null, ...(lead ? {timeMs: null} : {})}, true); judge();
}
function scoreDoc(run, status) {
  const c = ST.c, t = calcTotal({...rulesOf(), buttons: c.scoreButtons || [], counts: J.counts, timedOut: J.timedOut, pointOut: !!J.pointOut});
  return {runId: run.id, classId: run.classId, courseId: run.courseId, display: run.display, carNumber: run.carNumber || '', counts: J.counts, marks: runMarks(J.counts, J.taps), base: t.base, penalty: t.penalty, total: t.total, timedOut: J.timedOut, pointOut: !!J.pointOut, timeMs: J.timeMs ?? null, pauses: (run.pauseLog || []).length, pausedMs: Number(run.pausedMs) || 0, status, judgeUid: user.uid, judgeName: jName(), ts: Date.now()};
}
// Each scoring tap with its time on the run clock (ms). timed = false: a count fixed on the compare screen, where the
// clock no longer says when it happened.
function logTap(b, d, timed = true) {
  const r = curRun(); if (!r) return;
  J.taps = [...(J.taps || []), {b, d, t: timed && r.startedAt ? Math.round(runElapsed(r, now())) : null}].slice(-300);
}
function curRun() { return queueNow().runs.find(r => r.id === J.runId); }
// Time out: the lead judge (or the only judge) pauses the run clock and resumes it. The pause lives on the run doc,
// so the partner judge's screen and the TV freeze and restart with it. Each pause is logged on the run (pauseLog:
// when in the run it began and how long it lasted) and its count and total go onto the score. Not awaited, so it
// works with no signal like the other clock writes.
function clockPause(on) {
  const r = ST.runs.find(x => x.id === J.runId); if (!r || r.state !== 'running' || r.stoppedMs != null || !clockLead(r.courseId) || on === !!r.pausedAt) return;
  const t = now(), p = `contests/${ST.cid}/runs/${r.id}`;
  if (on) db.set(p, {pausedAt: t, pauseLog: [...(r.pauseLog || []), {at: Math.round(runElapsed(r, t)), by: user.uid}]});
  else db.set(p, endPause(r, t));
}
function liveSave(run) { if (TWO()) { cardSave(run); paintPartner(); if (mySeat(run.courseId) !== 'lead') return; } db.set(`contests/${ST.cid}/scores/${run.id}`, scoreDoc(run, 'live')).catch(() => {}); }
async function pinSubmit() {
  const pin = ($('#pinin').value || '').trim(), m = $('#pinmsg'); if (!pin) return;
  try {
    // Each try is saved first (the rules allow 5, then a 15-minute wait), so a PIN can't be guessed endlessly.
    let wait; try { wait = await db.pinTry(`contests/${ST.cid}/pinTries/${user.uid}`, pin); } catch (e) { m.hidden = false; m.textContent = /permission/i.test(e.code || e.message || '') ? 'Too many PIN tries. Wait 15 minutes and try again, or ask an organizer.' : 'Could not check the PIN. Check the connection and try again.'; return; }
    if (wait) { m.hidden = false; m.textContent = `Too many PIN tries. Wait about ${wait} minute${wait === 1 ? '' : 's'} and try again, or ask an organizer.`; return; }
    if (db.demo) { const p = await db.get(`contests/${ST.cid}/private/judging`); if (!p || p.pin !== pin) throw new Error('bad pin'); }
    await db.set(`contests/${ST.cid}/judges/${user.uid}`, {pin, name: jName(), email: user.email || '', ts: Date.now()}, false);
  } catch (e) { m.hidden = false; m.textContent = 'That PIN was not accepted.'; }
}

// ---------- admin score editing ----------
function scoresTab() {
  const c = ST.c, body = $('#tabbody'), runs = queueNow().runs, scoreOf = id => ST.scores.find(s => s.id === id);
  if (ST.editing) {
    const e = ST.editing, run = runs.find(r => r.id === e.runId) || {}, old = scoreOf(e.runId) || {counts: {}};
    body.innerHTML = `<div class="card"><h3>${esc(run.display || old.display)}</h3><div class="sub">${esc((c.classes.find(k => k.id === (run.classId || old.classId)) || {}).name || '')}</div>
    ${(c.scoreButtons || []).map(b => `<div class="row" style="justify-content:space-between;margin-top:8px"><span>${esc(b.label)} <span class="sub">(${b.pts} each)</span></span><input type="number" min="0" id="ec_${b.id}" style="width:90px" value="${old.counts?.[b.id] || 0}"></div>`).join('')}
    <label class="f">Time (seconds, decimals ok)</label><input type="number" step="0.1" id="et" value="${old.timeMs != null ? (old.timeMs / 1000).toFixed(1) : ''}">
    <label class="f"><input type="checkbox" id="eto" ${old.timedOut ? 'checked' : ''}> Did not finish in time (${toLabel(c)})</label>
    <label class="f"><input type="checkbox" id="epo" ${old.pointOut ? 'checked' : ''}> Point out (run was stopped at the point limit)</label>
    ${old.status === 'final' ? '<label class="f">Why is this score being changed? <span class="req">*</span></label><input id="ereason" maxlength="300" placeholder="e.g. Judges reviewed video: one gate penalty too many">' : ''}
    <p><button class="btn pri" data-a="savescore">Save score</button> <button class="btn" data-a="cancelscore">Cancel</button> ${scoreOf(e.runId) ? '<button class="btn warn" data-a="delscore">Delete score and re-queue</button>' : ''}</p>
    <div id="sigshow"></div>
    ${old.twoJudge ? `<div class="note">Scored by two judges${old.disagreed ? ', who disagreed at first and reconciled' : ', who agreed'}.${(old.judges || []).map(j => `<div class="sub">${esc(j.seat === 'lead' ? 'Lead' : 'Second')} (${esc(j.name)}) at finish: ${(c.scoreButtons || []).map(b => `${esc(b.label)} ${j.atFinish?.[b.id] || 0}`).join(', ')}</div>`).join('')}</div>` : ''}
    ${(old.history || []).length ? `<div class="sub">Edited ${old.history.length} time(s). Earlier totals: ${old.history.map(h => h.total).join(', ')}</div>` : ''}
    <h3>Change history</h3>${historyHTML(e.runId)}
    <h3>Log a dispute</h3><p class="sub">Record a driver's or judge's challenge to this score. It stays in the list until resolved.</p>
    <textarea id="dtext" rows="2" maxlength="500" placeholder="What is being disputed, and by whom"></textarea><p><button class="btn sm" data-a="dlog" data-r="${e.runId}">Log dispute</button></p></div>`; return;
  }
  const missing = runs.filter(r => r.state === 'done' && !scoreOf(r.id));
  paint(body, disputesHTML() + (missing.length ? `<h2>Finished without a score</h2>${missing.map(r => `<div class="card row"><div class="grow">${esc(r.display)}</div><button class="btn sm" data-a="editscore" data-r="${r.id}">Enter score</button></div>`).join('')}` : '')
  + (c.classes || []).map(k => { const rows = ST.scores.filter(s => s.classId === k.id).sort((a, b) => a.total - b.total);
    return `<div class="sec"><b>${esc(k.name)}</b></div><div class="card">${rows.map(r => `<div class="deck row"><div class="grow">${esc(r.display)} ${r.status === 'live' ? '<span class="pill w">in progress</span>' : ''}${r.edited ? '<span class="pill w">edited</span>' : ''}${r.status === 'final' ? (r.signed ? '<span class="pill">signed</span>' : r.signed === false ? '<span class="pill w">unsigned</span>' : '') : ''}${r.twoJudge ? `<span class="pill">2 judges</span>${r.disagreed ? '<span class="pill w">reconciled</span>' : ''}` : ''}</div><b>${r.total}</b><span class="sub" style="width:60px;text-align:right">${fmtTime(r.timeMs)}</span><button class="btn sm" data-a="editscore" data-r="${r.id}">Edit</button></div>`).join('') || '<div class="muted">No scores yet</div>'}</div>`; }).join(''));
}
// ---------- score change history ----------
// Every score that is finalized, entered, edited, voided or deleted leaves a permanent entry: who, when, before, after and why.
const scoreSnap = s => s ? {total: s.total ?? null, timeMs: s.timeMs ?? null, counts: s.counts || {}, timedOut: !!s.timedOut, pointOut: !!s.pointOut, status: s.status || ''} : null;
function audit(runId, action, before, after, reason = '') {
  const run = ST.runs.find(r => r.id === runId) || {};
  return db.set(`contests/${ST.cid}/audit/${runId}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, {runId, display: run.display || after?.display || before?.display || '', classId: run.classId || after?.classId || before?.classId || '',
    action, before: scoreSnap(before), after: scoreSnap(after), reason: String(reason || '').slice(0, 300), by: user?.uid || '', byName: user?.name || user?.email || '', at: Date.now()}, false).catch(() => {});
}
const AUDIT_WORD = {final: 'Scored', entered: 'Entered by hand', edit: 'Edited', delete: 'Deleted and re-queued', void: 'Run voided', dispute: 'Dispute logged', resolved: 'Dispute resolved'};
function historyHTML(runId) {
  const list = (ST.audit || []).filter(x => x.runId === runId); if (!list.length) return '<p class="sub">No changes recorded yet.</p>';
  const v = s => s ? `${s.total ?? '\u2013'} pts${s.timeMs != null ? ' \u00b7 ' + fmtTime(s.timeMs) : ''}${s.timedOut ? ' \u00b7 timed out' : ''}${pauseTxt(s) ? ' \u00b7 ' + pauseTxt(s) : ''}` : '\u2013';
  return `<div class="hist">${list.map(x => `<div class="hrow"><b>${esc(AUDIT_WORD[x.action] || x.action)}</b> <span class="sub">${new Date(x.at).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})} \u00b7 ${esc(x.byName || 'someone')}</span>
    ${x.before || x.after ? `<div class="sub">${x.before ? esc(v(x.before)) + ' \u2192 ' : ''}${x.after ? esc(v(x.after)) : 'removed'}</div>` : ''}${x.reason ? `<div>\u201c${esc(x.reason)}\u201d</div>` : ''}</div>`).join('')}</div>`;
}
function disputesHTML() {
  const open = (ST.disputes || []).filter(d => d.status === 'open'); if (!open.length) return '';
  return `<h2>Open disputes</h2>${open.map(d => `<div class="card"><b>${esc(d.display)}</b> <span class="sub">${esc((ST.c.classes.find(k => k.id === d.classId) || {}).name || '')} \u00b7 logged by ${esc(d.byName)} ${new Date(d.at).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})}</span><div>${esc(d.text)}</div>
    <div class="row"><input id="res_${d.id}" placeholder="How it was resolved" style="flex:1"><button class="btn sm pri" data-a="dresolve" data-id="${d.id}">Resolve</button><button class="btn sm" data-a="editscore" data-r="${d.runId}">Open score</button></div></div>`).join('')}`;
}
async function saveScore() {
  const c = ST.c, e = ST.editing, runs = queueNow().runs, run = runs.find(r => r.id === e.runId) || {}, old = ST.scores.find(s => s.id === e.runId);
  const counts = {}; (c.scoreButtons || []).forEach(b => { counts[b.id] = Math.max(0, Number($('#ec_' + b.id).value) || 0); });
  const timedOut = $('#eto').checked, secs = $('#et').value, t = calcTotal({...rulesOf(), buttons: c.scoreButtons || [], counts: counts, timedOut: timedOut, pointOut: $('#epo').checked});
  const reason = ($('#ereason')?.value || '').trim();
  if (old?.status === 'final' && !reason) { $('#ereason')?.focus(); return toast('Please say why the score is being changed.'); }
  const hist = old ? [...(old.history || []), {total: old.total, timeMs: old.timeMs, counts: old.counts, timedOut: old.timedOut, at: Date.now(), by: user.email}] : [];
  await db.set(`contests/${ST.cid}/scores/${e.runId}`, {runId: e.runId, classId: run.classId || old?.classId, courseId: run.courseId || old?.courseId, display: run.display || old?.display, counts, marks: runMarks(counts, old?.marks), base: t.base, penalty: t.penalty, total: t.total, timedOut, pointOut: $('#epo').checked, timeMs: secs === '' ? null : Math.round(Number(secs) * 1000), status: 'final', edited: !!old, editedBy: user.email, editedAt: Date.now(), history: hist, ts: old?.ts || Date.now()}, true);
  if (run.state !== 'done') await db.set(`contests/${ST.cid}/runs/${e.runId}`, {state: 'done', finishedAt: Date.now()});
  audit(e.runId, old?.status === 'final' ? 'edit' : 'entered', old?.status === 'final' ? old : null, {total: t.total, timeMs: secs === '' ? null : Math.round(Number(secs) * 1000), counts, timedOut, pointOut: $('#epo').checked, status: 'final', display: run.display || old?.display, classId: run.classId || old?.classId}, reason);
  ST.editing = null; scoresTab();
}

// ---------- events ----------
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.sn) { sset[t.dataset.sn] = t.type === 'range' ? Number(t.value) : t.checked; saveSnd(); return; }
  if (t.id === 'q') { ST.q = t.value; if (ST.drawn === 'checkin') ckList(); return; }
  if (t.dataset.lines && D) { put(D, t.dataset.lines, t.value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 30)); return; }
  if (t.dataset.p && D && /^(start|end|tz|regMode|regOpenAt|regCloseAt|published)/.test(t.dataset.p)) setTimeout(() => { if (t.dataset.p === 'start' && D.start && (!D.end || D.end < D.start)) { D.end = D.start; const en = $('[data-p=end]'); if (en) en.value = D.start; } { const en = $('[data-p=end]'); if (en) en.min = D.start || ''; } if (/^(start|end)$/.test(t.dataset.p)) redrawSeasonBox(); const el = $('#regnow'), ra = $('#regat'); if (el && D) el.innerHTML = regNowHTML(D); if (ra && D) ra.classList.toggle('off', D.regMode !== 'auto'); }, 0);
  if (t.dataset.p && D) { let v = t.type === 'checkbox' ? t.checked : t.dataset.nn ? (t.value.trim() === '' ? null : Number(t.value)) : (t.dataset.n || t.type === 'number' ? Number(t.value) : t.value); put(D, t.dataset.p, v); }
  if (t.closest('#rf')) ST.regMsg = null;
  if (t.closest('#rf')) { if (t.dataset.q) readAnswer(t, reg.answers); else if (t.name === 'first' || t.name === 'last') { reg[t.name] = t.value; reg.typed = true; } else if (t.dataset.rself) { reg.self = {...(reg.self || {}), [t.dataset.rself]: t.type === 'checkbox' ? (t.checked ? 1 : 0) : Number(t.value)}; }
    else if (t.dataset.rkid) { const k = t.dataset.rkid, j = Number(t.dataset.j), a = [...(reg.kidCounts?.[k] || [])]; while (a.length <= j) a.push(0); a[j] = t.type === 'checkbox' ? (t.checked ? 1 : 0) : Number(t.value); reg.kidCounts = {...(reg.kidCounts || {}), [k]: a}; }
    else if (t.dataset.nick) { const a = [...(reg.kidNames || [])]; a[Number(t.dataset.nick)] = t.value.slice(0, 20); reg.kidNames = a; regRedraw('cls'); }
    else if (t.dataset.rnum) { const k = t.dataset.rnum; reg.numFor = {...(reg.numFor || {}), [k]: {...(reg.numFor?.[k] || {}), [t.dataset.key]: t.value.trim()}}; liveNumbers(); }
    else if (t.dataset.rcar) { const k = t.dataset.rcar; reg.carsFor = {...(reg.carsFor || {}), [k]: {...(reg.carsFor?.[k] || {}), [t.dataset.key]: t.value}}; if (t.dataset.key === 's0') reg.cars = {...(reg.cars || {}), [k]: t.value}; }
    else if (t.dataset.car) { reg.cars = reg.cars || {}; reg.cars[t.dataset.car] = t.value; } else if (t.type === 'checkbox') reg[t.name] = t.checked; else if (t.name) reg[t.name] = t.value; }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.closest('#rf') && t.name === 'adult') { if (!isMinor()) reg.age13 = false; if (!isAdultReg()) reg.parent = false; regRedraw(); }
  if (t.closest('#rf') && (t.name === 'parent' || t.name === 'young' || t.name === 'kidConsent')) { if (t.name === 'young') reg.young = Number(t.value); regRedraw(); }
  if (t.closest('#rf') && (t.dataset.rself || t.dataset.rkid || t.dataset.rcar)) regRedraw('cls');
  if (t.dataset.a === 'truck') { setTruck(t).catch(x => toast('Could not save: ' + x.message)); return; }
  if (t.dataset.a === 'kidname') { saveKidName(t).catch(x => toast('Could not save: ' + x.message)); return; }
  if (t.dataset.a === 'jto') { J.timedOut = t.checked; if (TWO()) cardSave(curRun(), {}, true); judge(); }
  if (t.dataset.a === 'sjudge') { logAct('judges', `Assigned ${t.value ? (ST.unlocked || []).find(j => j.id === t.value)?.name || 'a judge' : 'no judge'} to ${ST.runs.find(r => r.id === t.dataset.r)?.display || 'a run'}`); pinJudge(t.dataset.r, Number(t.dataset.s), t.value); t.blur(); return; }
  if (t.dataset.a === 'addj') { if (t.value) judgeEdit(0, j => (j[t.dataset.c] = [...(j[t.dataset.c] || []), t.value])); }
  if (t.dataset.a === 'ck') { const en = entryById(t.dataset.id), s = slotById(en, t.dataset.s), f = t.dataset.f, v = t.checked;
    if (!actOk({dataset: t.dataset, checked: !v})) { t.checked = !v; return toast('Your organizer hasn\u2019t given you this job.'); }
    logAct(f, `${en.name}, ${s.k.name}: ${f === 'paid' ? (v ? 'marked paid' : 'marked unpaid') : (v ? 'passed tech' : 'tech unticked')}`);
    patchRun(en, s, {[f]: v}); checkTick();
    if (f === 'paid') toast(`${v ? 'Paid' : 'Unpaid'}: ${en.name}, ${s.k.name} ($${s.fee}).`, () => patchRun(en, s, {paid: !v}), 5000); }
  if (t.dataset.p && D && t.closest('.fb') && (t.type === 'checkbox' || t.dataset.fbre)) { put(D, t.dataset.p, t.type === 'checkbox' ? t.checked : t.value); if (t.dataset.fbre && !D.regForm.fields[Number(t.dataset.p.split('.')[2])].options) D.regForm.fields[Number(t.dataset.p.split('.')[2])].options = ['Option 1', 'Option 2']; ST.drawn = null; setup(); return; }
  if (t.dataset.p && D && ['seasonId', 'seriesId'].includes(t.dataset.p)) { Object.assign(D, seasonPatch(D, t.dataset.p, t.value)); redrawSeasonBox(); return; }
  if (t.dataset.ms && ST.c && ['seasonId', 'seriesId', 'countsSeason'].includes(t.dataset.ms)) { const v = t.type === 'checkbox' ? t.checked : t.value;
    db.set('contests/' + ST.cid, t.dataset.ms === 'countsSeason' ? {countsSeason: v} : seasonPatch(ST.c, t.dataset.ms, v)).then(() => { toast('Saved.'); setTimeout(redrawSeasonBox, 300); }).catch(x => toast('Could not save: ' + (x.message || x))); return; }
  if (t.dataset.p && D && t.tagName === 'SELECT') { put(D, t.dataset.p, t.value); if (t.dataset.p === 'theme') { applyTheme(t.value, ST.cid); db.set('contests/' + ST.cid, {theme: t.value}); }
    if (t.dataset.p === 'soundSet') db.set('contests/' + ST.cid, {soundSet: t.value}).then(() => toast(t.value ? `This event now uses the set "${setById(t.value)?.name || ''}".` : 'This event now uses the competition pack.')).catch(() => toast('Could not save. Check the connection.')); }
});
document.addEventListener('submit', e => { if (e.target.id === 'rf') { e.preventDefault(); submitReg(e.target); } });
document.addEventListener('click', e => { const f = e.target.closest('[data-fb]'); if (f && D) formAction(f); });
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-a]'); if (!t || t.matches('input,select')) return;
  const a = t.dataset.a, id = t.dataset.id, en = id && ST.entries ? entryById(id) : null;
  if (ST.c && a in ACT_JOBS && !actOk(t)) return toast('Your organizer hasn\u2019t given you this job.');
  if (ST.c && LOG_ACTS[a] && TEAM()) { try { const w = LOG_ACTS[a](t, en); if (w) logAct(a, w); } catch (x) {} }
  if (location.hash.startsWith('#/me') && await profileClick(a, t, app)) return;
  if (a === 'out') { await db.signOut(); location.hash = '#/'; }
  else if (a === 'google') { try { await db.signInGoogle(); location.hash = lastHash || '#/'; } catch (x) { signInPage('Sign-in failed: ' + x.message); } }
  else if (a === 'scode') {
    const email = ($('#em')?.value || '').trim(), code = ($('#scode')?.value || '').replace(/\D/g, '');
    if (code.length !== 6) { $('#scerr').textContent = 'Enter the 6-digit code from the email.'; return; }
    t.disabled = true; t.textContent = 'Checking\u2026';
    try { await db.signInWithCode(email, code); location.hash = lastHash || '#/'; } catch (x) { t.disabled = false; t.textContent = 'Sign in'; $('#scerr').textContent = x.message; }
  }
  else if (a === 'elink') {
    const v = $('#em').value.trim(); if (!v) return;
    t.disabled = true; t.textContent = 'Sending\u2026';
    try {
      const how = await db.emailLink(v);
      signInPage('', {sent: v, how});
    } catch (x) {
      const code = x.code || x.message || '';
      signInPage(/too-many|quota/i.test(code) ? 'Too many sign-in emails were sent. Wait a few minutes, or use Continue with Google.'
        : /unauthorized-continue-uri|unauthorized-domain/i.test(code) ? `Email sign-in isn\u2019t switched on for ${location.host} yet, so no link was sent. Use Continue with Google for now. (Organizers: add ${location.host} in Firebase \u2192 Authentication \u2192 Settings \u2192 Authorized domains.)`
        : x.message);
    }
  }
  else if (a === 'newc') newContest();
  else if (a === 'fs') { const de = document.documentElement; try { await (de.requestFullscreen ? de.requestFullscreen() : de.webkitRequestFullscreen?.()); } catch (x) {} }
  else if (a === 'bigscreen') { e.preventDefault(); document.body.classList.toggle('big-screen'); }
  else if (a === 'fbnoop') {}
  else if (a === 'applyrs') { const v = $('#rssel')?.value; if (!v) return toast('Choose a ruleset first.');
    const r = findRuleset(v, D.compId || ''); if (!r) return;
    if (!confirm(`Use ${r.name} scoring? This replaces the scoring buttons, time limit, point out and DNF settings. Press Save afterwards to keep it.`)) return;
    Object.assign(D, rulesetPatch(v, r));
    ST.drawn = null; setup(); toast(`${r.name} scoring loaded. Press Save to keep it.`); }
  else if (a === 'rsupdate') { const n = newerRuleset(D); if (!n || rulesLocked()) return; Object.assign(D, pushPatch(D, n.row.todo)); ST.drawn = null; setup(); toast(`${n.r.name} updated here. Press Save to keep it.`); }
  else if (a === 'rskeep') { const n = newerRuleset(D); if (!n) return; const kept = {...D.ruleset, kept: n.r.rev || 1}; D.ruleset = kept; await db.set('contests/' + ST.cid, {ruleset: {kept: kept.kept}}); ST.drawn = null; setup(); toast('Kept. You can still pick the new version from the list.'); }
  else if (a === 'savers') { const name = await askRulesetName(D.ruleset?.name || D.name || ''); if (!name?.trim()) return;
    const s = await saveScoringAs(D, name.trim(), user.uid); if (!s) return;
    D.ruleset = stampOf(s.ref, s.r); ST.drawn = null; setup();
    toast(`Saved "${s.r.name}" for this competition\u2019s events. Press Save to keep this event linked to it.`); }
  else if (a === 'accreset') { D.accent = ''; await db.set('contests/' + ST.cid, {accent: ''}); ST.drawn = null; setup(); }
  else if (a === 'ckgo') { ST.ckf = t.dataset.f; ST.q = ''; }
  else if (a === 'excsv') exportCSV();
  else if (a === 'excopy') exportText();
  else if (a === 'ckf') { ST.ckf = t.dataset.f; checkin(); }
  else if (a === 'regchgx') { const el = $('#regchg'); if (el) { el.hidden = true; el.dataset.more = ''; } }
  else if (a === 'regchgopen') { const el = $('#regchg'); if (el) { el.hidden = true; el.dataset.more = ''; } ST.open = {...(ST.open || {}), [t.dataset.id]: true}; ST.ckf = 'all'; ST.q = ''; location.hash = `#/c/${ST.cid}/checkin`; if (ST.tab === 'checkin') { ST.drawn = null; draw('checkin'); } }
  else if (a === 'tog') { ST.open = {...(ST.open || {}), [id]: !(ST.open || {})[id]}; checkin(); }
  else if (a === 'here') { const was = en.present; await setPresent(en); if (was) toast(`${en.name} marked not here.`, () => setPresent({...en, present: false})); }
  else if (a === 'fp') db.set(`contests/${ST.cid}/entries/${id}`, {free: Math.min((en.free || 0) + 1, slotsFor(en).length)});
  else if (a === 'fm') db.set(`contests/${ST.cid}/entries/${id}`, {free: Math.max(0, (en.free || 0) - 1)});
  else if (a === 'rate') { const s = slotById(en, t.dataset.s); patchRun(en, s, {young: !s.young}); }
  else if (a === 'dp') addDriver(en, t.dataset.k, 1);
  else if (a === 'dm') addDriver(en, t.dataset.k, -1);
  else if (a === 'delcontest') {
    const name = ST.c.name || 'this event', ne = (ST.entries || []).length, ns = (ST.scores || []).length;
    const typed = await ask({title: 'Delete this event?', message: `This permanently deletes "${name}", including ${ne} registration${ne === 1 ? '' : 's'} and ${ns} score${ns === 1 ? '' : 's'}. It can’t be undone. To just hide it, untick Published instead.\n\nType DELETE to confirm.`, placeholder: 'DELETE', mustType: 'DELETE', ok: 'Delete event', danger: true});
    if (typed === null) return;
    const cid = ST.cid, comp = ST.c.compId, paths = [];
    toast('Deleting…', null, 30000);
    for (const col of ['entries', 'runs', 'scores', 'cards', 'seats', 'breaks', 'sigs', 'judges', 'live', 'private', 'disputes', 'prizes', 'commonPrizes', 'prizeCodes', 'prizeCosts', 'shipping', 'ssEntries', 'ballots', 'perks', 'results']) {
      const docs = col === 'entries' ? ST.entries : col === 'runs' ? ST.runs : col === 'scores' ? ST.scores : col === 'cards' ? ST.cards : col === 'seats' ? ST.seats : col === 'breaks' ? ST.breaks : await db.list(`contests/${cid}/${col}`).catch(() => []);
      (docs || []).forEach(d => paths.push(`contests/${cid}/${col}/${d.id}`));
    }
    // The event's own record first, waiting for the database's real answer: if it's refused, nothing else is touched.
    try { await db.delNow('contests/' + cid); }
    catch (e) { toast(e?.code === 'permission-denied' ? `"${name}" wasn’t deleted: only admins and this competition’s moderators can delete events. Check which account you’re signed in with.` : `"${name}" wasn’t deleted: ${e?.message || 'no answer from the server'}. Check the connection and try again.`, null, 12000); return; }
    if (await db.fresh('contests/' + cid).catch(() => null)) { toast(`"${name}" wasn’t deleted. Try again.`, null, 10000); return; }
    clearSubs(); D = null;
    for (let i = 0; i < paths.length; i += 25) await Promise.all(paths.slice(i, i + 25).map(p => db.del(p).catch(() => {})));
    location.hash = comp ? '#/k/' + comp : '#/'; toast(`Deleted "${name}".`);
  }
  else if (a === 'delentry') { const snap = snapDocs([`contests/${ST.cid}/entries/${id}`, ...slotsFor(en).map(s => `contests/${ST.cid}/runs/${s.id}`)]); for (const s of slotsFor(en)) await db.del(`contests/${ST.cid}/runs/${s.id}`); await db.del(`contests/${ST.cid}/entries/${id}`); toast(`Deleted ${en.name}\u2019s registration.`, () => restoreDocs(snap), 10000); }
  else if (a === 'walkin') walkIn();
  else if (a === 'st' && t.dataset.v === 'called') callRun(t);
  else if (a === 'st') { const rid = t.dataset.r, v = t.dataset.v, was = runsNow().find(x => x.id === rid), snap = snapDocs([`contests/${ST.cid}/runs/${rid}`]); await setState(rid, v); if (v === 'called') pushCalled(rid);
    // No-show for the driver at the line: call the next driver on that course straight away (undo puts both back).
    const nx = v === 'back' && was?.state === 'called' ? await callNextAfter(was) : null;
    if (nx) snap.push(nx.snap);
    const r = snap[0][1], msg = {back: `${r?.display || 'Driver'} sent to the back of the line.${nx ? ` ${dn(nx.run)} called to the line.` : ''}`, done: `Run ended for ${r?.display || 'driver'} (no score).`}[v];
    if (msg) toast(msg, () => restoreDocs(snap)); }
  else if (a === 'pin') pinSubmit();
  else if (a === 'jc') { J = {courseId: t.dataset.c}; jPick = t.dataset.c === dutyCourse(user.uid) ? null : t.dataset.c; ST.drawn = null; judge(); }
  else if (a === 'rcstart') startCountdown(t.dataset.r);
  else if (a === 'jstart') { if (canRunClock(J.courseId)) startCountdown(t.dataset.r); }
  else if (a === 'cdcancel') { clearInterval(CD.t); stopCdSounds(); CD = {}; await db.set(`contests/${ST.cid}/runs/${t.dataset.r}`, {state: 'called', startedAt: null}); J = {courseId: J.courseId}; ST.drawn = null; judge(); }
  else if (a === 'sndpanel') sndPanel();
  else if (a === 'sndtest') { dingDong(); setTimeout(() => clink(0), 1100); setTimeout(submitChime, 1400); }
  // An accidental tap that set off a point out: take that tap back off and carry on scoring, clock running again.
  else if (a === 'jundo') { const b = (J.last || []).pop(); if (b && J.counts[b] > 0) { J.counts[b]--; logTap(b, -1); } undoBloop(); const r = curRun(); if (r) liveSave(r); backToScoring(); }
  else if (a === 'jchrome') { ST.jchrome = !ST.jchrome; judge(); }
  else if (a === 'jp' || a === 'jm') { const b = t.dataset.b, n = Math.max(0, (J.counts[b] || 0) + (a === 'jp' ? 1 : -1)); if (n !== (J.counts[b] || 0)) logTap(b, a === 'jp' ? 1 : -1); J.last = J.last || []; if (a === 'jp') J.last.push(b); else { const ix = J.last.lastIndexOf(b); if (ix >= 0) J.last.splice(ix, 1); } clink((ST.c.scoreButtons || []).findIndex(x => x.id === b), a === 'jm'); J.counts[b] = n; $('#n_' + b).textContent = n; const r = curRun(), c = ST.c; $('#tot').textContent = calcTotal({...rulesOf(), buttons: c.scoreButtons || [], counts: J.counts, timedOut: J.timedOut, pointOut: !!J.pointOut}).total; if (r) liveSave(r); if (a === 'jp') checkPointOut(); }
  else if (a === 'jfinish') { const r = curRun(), lead = !TWO() || mySeat(r.courseId) === 'lead'; J.timeMs = lead ? Math.min(runElapsed(r, now()), (ST.c.timeLimitSec || 180) * 1000) : null; J.finishing = true;
    if (lead) db.set(`contests/${ST.cid}/runs/${r.id}`, {stoppedMs: J.timeMs, ...endPause(r, now())});
    if (TWO()) await cardSave(r, {atFinish: {...J.counts}, ...(lead ? {timeMs: J.timeMs} : {})}, true); if (TWO() && lead) liveSave(r); judge(); }
  else if (a === 'jback') backToScoring();
  else if (a === 'jpause' || a === 'jresume') clockPause(a === 'jpause');
  else if (a === 'seat') takeSeat(J.courseId, t.dataset.s);
  else if (a === 'brkreq') { const m = mySeat(J.courseId); if (m && confirm('Ask a standby judge to take over your seat for a while?')) { await db.add(`contests/${ST.cid}/breaks`, {courseId: J.courseId, seat: m, uid: user.uid, name: jName(), status: 'open', ts: Date.now()}); toast('Break requested. Standby judges have been alerted.'); if (ST.tab === 'judge') judge(); } }
  else if (a === 'brkcancel') db.set(`contests/${ST.cid}/breaks/${t.dataset.id}`, {status: 'cancelled'});
  else if (a === 'brkcover') { const b = (ST.breaks || []).find(x => x.id === t.dataset.id); if (b?.status === 'open') { await db.set(`contests/${ST.cid}/breaks/${b.id}`, {status: 'covered', coverUid: user.uid, coverName: jName(), coveredAt: Date.now()}); applyCovers(); } else toast('Someone else is already covering that.'); }
  else if (a === 'unseat') { const m = mySeat(J.courseId); if (m) db.set(`contests/${ST.cid}/seats/${J.courseId}`, {[m]: null}); }
  else if (a === 'clearseat') { const snap = snapSeat(t.dataset.c); await db.set(`contests/${ST.cid}/seats/${t.dataset.c}`, {lead: null, second: null}); toast('Judge seats cleared.', () => db.set(`contests/${ST.cid}/seats/${t.dataset.c}`, snap)); }
  else if (a === 'cp' || a === 'cm') { const b = t.dataset.b, n = Math.max(0, (J.counts[b] || 0) + (a === 'cp' ? 1 : -1)); if (n !== (J.counts[b] || 0)) logTap(b, a === 'cp' ? 1 : -1, false); J.counts[b] = n; clink((ST.c.scoreButtons || []).findIndex(x => x.id === b), a === 'cm'); const r = curRun(); if (r) liveSave(r); judge(); }
  else if (a === 'jconf') { const r = curRun(); await cardSave(r, {confirmed: true, sig: cardSig(ST.c.scoreButtons || [], J.counts, J.timedOut), atFinish: cardOf(r.id, user.uid)?.atFinish || {...J.counts}, ...(J.timeMs != null && mySeat(r.courseId) === 'lead' ? {timeMs: J.timeMs} : {})}, true); checkTick(); judge(); }
  else if (a === 'junconf') { const r = curRun(); await cardSave(r, {confirmed: false, atFinish: cardOf(r.id, user.uid)?.atFinish || {...J.counts}}, true); judge(); }
  else if (a === 'sigclear') sigPad($('#sigpad'));
  else if (a === 'sigdone') { t.disabled = true; finishSigned(true); }
  else if (a === 'signone') { if (confirm('Submit this score without a signature? It will be marked unsigned for the organizer.')) finishSigned(false); }
  else if (a === 'sigback') { const r = curRun(); J.signing = null; ST.drawn = null; if (TWO()) await cardSave(r, {confirmed: false, atFinish: cardOf(r.id, user.uid)?.atFinish || {...J.counts}}, true); judge(); }
  else if (a === 'jsubmit' && !J.signed) { J.signing = J.runId; ST.drawn = null; judge(); }
  else if (a === 'jsubmit') { const r = curRun(); clearTimeout(wt); await db.set(`contests/${ST.cid}/scores/${r.id}`, scoreDoc(r, 'final')); audit(r.id, 'final', null, scoreDoc(r, 'final')); await db.set(`contests/${ST.cid}/runs/${r.id}`, {state: 'done', finishedAt: Date.now()}); submitChime(); J = {courseId: J.courseId}; judge(); }
  else if (a === 'jvoid') { const rid = t.dataset.r; audit(rid, 'void', ST.scores.find(x => x.id === rid), null); const snap = [...snapDocs([`contests/${ST.cid}/scores/${rid}`, `contests/${ST.cid}/runs/${rid}`]), ...(ST.cards || []).filter(x => x.runId === rid).map(x => [`contests/${ST.cid}/cards/${x.id}`, strip(x)])]; await db.del(`contests/${ST.cid}/scores/${rid}`).catch(() => {}); for (const x of (ST.cards || []).filter(x => x.runId === rid)) await db.del(`contests/${ST.cid}/cards/${x.id}`); await db.set(`contests/${ST.cid}/runs/${rid}`, {state: 'called', startedAt: null}); J = {courseId: J.courseId}; judge(); toast('Run voided. The driver is back at the line.', async () => { J = {courseId: J.courseId}; await restoreDocs(snap); }, 10000); }
  else if (a === 'editscore') { ST.editing = {runId: t.dataset.r}; scoresTab(); const sg = await db.get(`contests/${ST.cid}/sigs/${t.dataset.r}`).catch(() => null), el = $('#sigshow');
    if (el) el.innerHTML = sg?.img ? `<div class="sub">Signed by the ${sg.signer === 'guardian' ? 'parent or guardian' : 'driver'}</div><img class="sigimg" src="${esc(sg.img)}" alt="Signature">` : (ST.scores.find(x => x.id === t.dataset.r)?.signed === false ? '<p class="note">Submitted without a signature.</p>' : ''); }
  else if (a === 'dlog') { const txt = ($('#dtext')?.value || '').trim(); if (!txt) return toast('Describe the dispute first.'); const run = ST.runs.find(r => r.id === t.dataset.r) || {};
    await db.set(`contests/${ST.cid}/disputes/${t.dataset.r}_${Date.now().toString(36)}`, {runId: t.dataset.r, display: run.display || '', classId: run.classId || '', text: txt.slice(0, 500), status: 'open', by: user.uid, byName: jName(), at: Date.now()}, false);
    audit(t.dataset.r, 'dispute', null, null, txt); $('#dtext').value = ''; toast('Dispute logged. It shows at the top of the Scores tab until resolved.'); }
  else if (a === 'dresolve') { const d = (ST.disputes || []).find(x => x.id === t.dataset.id), how = ($('#res_' + t.dataset.id)?.value || '').trim(); if (!d) return; if (!how) return toast('Say how it was resolved.');
    await db.set(`contests/${ST.cid}/disputes/${d.id}`, {status: 'resolved', resolution: how.slice(0, 300), resolvedBy: jName(), resolvedAt: Date.now()}); audit(d.runId, 'resolved', null, null, how); }
  else if (a === 'wlin') { const e = entryById(t.dataset.id), k = t.dataset.k, w = e?.wait?.[k]; if (!w) return;
    await db.set(`contests/${ST.cid}/entries/${e.id}`, {counts: {...(e.counts || {}), [k]: (e.counts?.[k] || 0) + w.n}, wait: {...e.wait, [k]: null}}); toast(`${e.name} moved into ${(ST.c.classes.find(x => x.id === k) || {}).name}.`);
    if (!DEMO) fetch('/api/reg-sync', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: ST.cid, moved: [{entryId: e.id, classId: k}]})}).catch(() => {}); }
  else if (a === 'tvpod') { ST.tvPodium = !ST.tvPodium; const r = $('#tabbody .tvroot'); if (r) r.remove(); ST.drawn = null; draw('tv'); }
  else if (a === 'resmail') { const test = t.dataset.test === '1', out = $('#resmsg');
    if (!test && !confirm('Email every driver who ran their results now?')) return;
    if (DEMO) { if (out) out.textContent = 'Demo mode can\u2019t send email.'; return; }
    if (out) out.textContent = 'Sending\u2026';
    try { const r = await fetch('/api/results-email', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: ST.cid, idToken: await db.idToken(), test})}), j = await r.json();
      if (out) out.textContent = r.ok ? (test ? `Sample sent to ${user.email}.` : `Sent to ${j.sent} of ${j.of} drivers.`) : 'Not sent: ' + (j.error || r.status);
      if (r.ok && !test) db.set(`contests/${ST.cid}/live/state`, {resultsMailedAt: Date.now()}).catch(() => {}); } catch (e) { if (out) out.textContent = 'Not sent: ' + e.message; } }
  else if (a === 'shareres') shareResult(t.dataset.r);
  else if (location.hash.includes('/practice') && practiceClick(a, t)) return;
  else if (a === 'chkrun') runChecks();
  else if (a === 'chkheard') { CHK.sound = t.dataset.v === '1' ? {ok: true, msg: 'Heard it clearly'} : {ok: false, msg: 'Too quiet: turn the volume up, flip the silent switch off, or use a speaker'}; checkTab(); saveCheck(); }
  else if (a === 'ckscan') ckScan();
  else if (a === 'ckscanx') ckScanStop();
  else if (a === 'ckopen') { ST.q = (entryById(t.dataset.id)?.name || '').split(' ')[0]; }
  else if (a === 'cancelscore') { ST.editing = null; scoresTab(); }
  else if (a === 'savescore') saveScore();
  else if (a === 'delscore') { const id = ST.editing.runId, why = ($('#ereason')?.value || '').trim(); if (!why) { $('#ereason')?.focus(); return toast('Please say why the score is being deleted.'); } audit(id, 'delete', ST.scores.find(x => x.id === id), null, why); const snap = snapDocs([`contests/${ST.cid}/scores/${id}`, `contests/${ST.cid}/runs/${id}`]); await db.del(`contests/${ST.cid}/scores/${id}`); await db.set(`contests/${ST.cid}/runs/${id}`, {state: 'waiting', seq: Date.now(), startedAt: null}); ST.editing = null; scoresTab(); toast('Score deleted and the run put back in the queue.', () => restoreDocs(snap), 10000); }

  else if (a === 'rcview') { ST.rcView = t.dataset.v; try { localStorage.setItem('sb_rcview', t.dataset.v); } catch (e) {} draw('run'); }
  else if (a === 'schedc') { ST.schedCourse = t.dataset.v; draw(ST.tab); }
  else if (a === 'schedmine') { ST.schedMine = !!t.dataset.v; draw(ST.tab); }
  else if (a === 'smove') nudgeRun(t.dataset.r, Number(t.dataset.d));
  else if (a === 'jrm') { if (STAFF()) await removeJudge(t.dataset.u); }
  else if (a === 'joff' || a === 'jon') await db.set(`contests/${ST.cid}/judges/${t.dataset.u}`, {off: a === 'joff'});
  else if (a === 'duty') { await db.set(`contests/${ST.cid}/judges/${user.uid}`, {off: t.dataset.v === 'off'}); toast(t.dataset.v === 'off' ? 'You\u2019re off duty. The schedule won\u2019t give you runs until you\u2019re back.' : 'You\u2019re back on duty.'); }
  else if (a === 'swtake') { if (t.dataset.cid !== ST.cid) { location.hash = `#/c/${t.dataset.cid}/judge`; return; } if (t.dataset.open && seatDoc(t.dataset.c)[t.dataset.k]?.uid) { swapBanner(); return toast('Someone just took that seat.'); } await takeSeat(t.dataset.c, t.dataset.k, !t.dataset.open); jPick = t.dataset.c; ST.drawn = null; swapBanner(); if (ST.tab === 'judge') judge(); else location.hash = `#/c/${ST.cid}/judge`; }
  else if (a === 'pushon') pushOn();
  else if (a === 'pushoff') pushOff();
  else if (a === 'pushtest') pushTest();
  else if (a === 'relieve') { const co = t.dataset.c, u = t.dataset.u, sd = seatDoc(co); judgeEdit(0, j => (j[co] = (j[co] || []).filter(x => x !== u)));
    for (const k of ['lead', 'second']) if (sd[k]?.uid === u) await db.set(`contests/${ST.cid}/seats/${co}`, {[k]: null}); }
  else if (a === 'swap') judgeEdit(0, j => (j[t.dataset.c] = (j[t.dataset.c] || []).filter(u => u !== t.dataset.u).concat(t.dataset.n)));
  else if (D && a === 'cgimport') {
    const i = Number(t.dataset.i), link = ($('#cg_' + i)?.value || '').trim(); if (!link) return toast('Paste the course\u2019s share link from the Crawlagon builder first.');
    t.disabled = true; t.textContent = 'Importing\u2026';
    try { const r = await fetch('/api/crawlagon?link=' + encodeURIComponent(link)), j = await r.json(); if (!r.ok) throw new Error(j.error || 'error ' + r.status);
      D.courses[i].crawlagon = j.link; D.courses[i].map = {gates: j.gates, line: j.line, bounds: j.bounds, counts: j.counts}; toast('Course imported. Save setup to keep it.'); }
    catch (e) { toast('Couldn\u2019t import: ' + (DEMO ? 'demo mode can\u2019t reach Crawlagon' : e.message)); }
    setup();
  }
  else if (D && a === 'cgclear') { const i = Number(t.dataset.i); delete D.courses[i].map; delete D.courses[i].crawlagon; setup(); }
  else if (D && ['adddate', 'deldate', 'addcourse', 'delcourse', 'addclass', 'delclass', 'addbtn', 'delbtn', 'genpin'].includes(a)) {
    const i = Number(t.dataset.i);
    if (a === 'adddate') D.dates.push({date: '', label: ''}); if (a === 'deldate') D.dates.splice(i, 1);
    if (a === 'addcourse') D.courses.push({id: 'c' + uid8(), name: 'Course ' + (D.courses.length + 1)}); if (a === 'delcourse') D.courses.splice(i, 1);
    if (a === 'addclass') D.classes.push({id: 'k' + uid8(), name: 'New class', courseId: D.courses[0]?.id || '', feeAdult: 10, feeYoung: 5, rules: ''});
    if (a === 'delclass' && confirm('Remove this class?')) D.classes.splice(i, 1);
    if (a === 'addbtn') D.scoreButtons.push({id: 'b' + uid8(), label: 'New button', pts: 1}); if (a === 'delbtn') D.scoreButtons.splice(i, 1);
    if (a === 'genpin') D._pin = String(Math.floor(100000 + Math.random() * 900000));
    setup();
  }
  else if (a === 'share') shareLink(t.dataset.k, t.dataset.id);
  else if (a === 'clson') { const comp = compById((t.dataset.m ? ST.c : D)?.compId || ''); if (!comp) return;
    if (t.dataset.m) { const next = toggleClass(ST.c.classes || [], comp, t.dataset.id, (ST.c.courses || [])[0]?.id || ''); if (!next) { t.checked = !t.checked; return; }
      db.set('contests/' + ST.cid, {classes: next}).then(() => { toast('Saved.'); setTimeout(() => { if (!STAFF()) modSetup(); }, 300); }).catch(x => toast('Could not save: ' + (x.message || x))); }
    else if (D) { const next = toggleClass(D.classes || [], comp, t.dataset.id, (D.courses || [])[0]?.id || ''); if (!next) { t.checked = !t.checked; return; } D.classes = next; ST.drawn = null; setup(); } }
  else if (a === 'pickseason') { if (t.dataset.m) { db.set('contests/' + ST.cid, {seasonId: t.dataset.v}).then(() => { toast('Saved.'); setTimeout(redrawSeasonBox, 300); }); } else if (D) { D.seasonId = t.dataset.v; redrawSeasonBox(); } }
  else if (a === 'dupe') dupDialog();
  else if (a === 'dupx') $('#dupm')?.remove();
  else if (a === 'dupgo') dupCreate();
  else if (a === 'withdraw') {
    const m = ST.mine; if (!m || m.present) return;
    if (!confirm(`Withdraw from ${ST.c.name}? Your spots go to the next people on any waitlist.${regState(ST.c, now()).open ? ' You can register again while registration is open.' : ' Registration is closed, so you can\u2019t re-enter online.'}`)) return;
    const {id: _i, ...rest} = m;
    try { await db.set(`contests/${ST.cid}/entries/${user.uid}`, {...rest, counts: {}, wait: {}, withdrawn: true, ts: Date.now()}, false); }
    catch (x) { return toast('Could not withdraw: ' + x.message); }
    if (!DEMO) fetch('/api/reg-sync', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: ST.cid})}).catch(() => {});
    if (!DEMO) db.idToken().then(t => fetch('/api/calendar', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: ST.cid, idToken: t, mode: 'cancel'})})).catch(() => {});
    if ((ST.ssEntries || []).some(x => x.id === user.uid)) db.del(`contests/${ST.cid}/ssEntries/${user.uid}`).catch(() => {});
    ST.regMsg = null; Object.assign(reg, {init: false}); toast('You have withdrawn from this event.'); ST.drawn = null; draw(ST.tab);
  }
  else if (a === 'savesetup') { const {_cid, id: _i, _pin, ...rest} = D; if (rest.end && rest.start && rest.end < rest.start) rest.end = rest.start; if (rest.start && !rest.end) rest.end = rest.start; Object.assign(rest, regFields(rest), {regOpen: rest.regMode !== 'closed'}); { const lw = liveWins(rest); if (lw) rest.liveWins = lw; else delete rest.liveWins; } LIVE_KEYS.forEach(k => { if (ST.c && ST.c[k] !== undefined) rest[k] = ST.c[k]; else delete rest[k]; }); const calChanged = ST.c && ST.c.published && calKey(ST.c) !== calKey(rest); rest.calSeq = (ST.c?.calSeq || 0) + (calChanged ? 1 : 0); try { await db.set('contests/' + ST.cid, rest, false); if (calChanged) calUpdate(); if (_pin) await db.set(`contests/${ST.cid}/private/judging`, {pin: String(_pin)}, false); $('#ssm').textContent = 'Saved.'; } catch (x) { $('#ssm').textContent = 'Could not save: ' + x.message; } }
});

// ---------- demo seed ----------
function seedDemo() {
  db.seedOnce(d => {
    const classes = [['SCX30 Box Stock', 'c1'], ['SCX30 Modified', 'c1'], ['24th Box Stock', 'c2'], ['24th Modified', 'c2'], ['1/18th Box Stock', 'c2'], ['Standard Tile Unlimited', 'c1']].map(([name, courseId], i) => ({id: 'k' + i, name, courseId, feeAdult: 10, feeYoung: 5, rules: `Demo rules for ${name}. Replace with your real class rules.`}));
    d.set('contests/demo', {name: 'Mini Rock Rumble (demo)', location: 'Fast & Fun Toy and Hobby', about: 'Demo data. Edit it under Setup.', published: true, regOpen: true, dates: [{date: '2026-12-05', label: 'Contest day'}], courses: [{id: 'c1', name: 'Course 1'}, {id: 'c2', name: 'Course 2'}], classes, generalRules: 'Be kind. Have fun. Marshals have the final say.', playlistUrl: '', timeLimitSec: 180, timePenalty: 10, requireTech: false, deckSize: 2, scoreButtons: [{id: 'b1', label: 'Gate touch', pts: 1}, {id: 'b2', label: 'Missed gate', pts: 5}, {id: 'b3', label: 'Rescue / hand touch', pts: 3}]}, false);
    d.set('contests/demo/private/judging', {pin: '123456'}, false);
    [['Alex Rivers', {k0: 1, k2: 1}], ['Sam Ortega', {k1: 1, k3: 1}], ['Jo Dunn', {k0: 2}], ['Pat Lee', {k2: 1, k5: 1}], ['Chris Fox', {k4: 1, k1: 1}]].forEach(([n, counts], i) =>
      d.set(`contests/demo/entries/demo-${i}`, {uid: 'demo-' + i, name: n, email: '', heard: 'Demo', prev: true, setup: i === 1, judge: i < 2 ? 'confident' : 'no', adult: true, young: counts.k0 === 2 ? 1 : 0, counts, ack: true, ts: Date.now() + i, present: false, free: 0}, false));
  });
}
main();
