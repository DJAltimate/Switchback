// Home page: the list of events, and creating a new event.
// Moved out of app.js unchanged; app.js passes in what it owns through G (live getters).
import {OPEN_TIME, linksPath, pullLinks} from './lib/courselinks.js';
import {onComps, compById, myComps, myModComps, onTeamOf, isOrgOf, comps, contestSeasonId, seasonById, seasonsOf, seasonGroups, seasonPicker, seasonHead, seasonBody, SEASONVIEW} from './orgs.js';
import {applyPlan} from './prizes.js';
import {listOrder} from './lib/recap.js';
import {doneOr, latestHTML} from './recapcard.js';
import {nextEventBox, followNext, stopNext} from './nextevent.js';
import {takeEvents, practiceHome} from './practice.js';
let G = {};
export function initHome(g) { G = g; }
// ---------- contest list ----------
// All events are watched once, for the home page and competition pages. Practice events are taken out here (practice.js).
let CONTESTS = null; const contestListeners = new Set();
function watchContests() { G.db.watch('contests', cs => { CONTESTS = takeEvents(cs); tellContests(); }); }
function tellContests() { contestListeners.forEach(f => { try { f(CONTESTS); } catch (e) {} }); }
function onContests(f) { contestListeners.add(f); return () => contestListeners.delete(f); }
function listPage() {
  const draw = () => {
    if (!CONTESTS) { G.app.innerHTML = '<h1>Events</h1>' + G.skLines(3); return; }
    const mine = myComps(), vis = listOrder(CONTESTS.filter(c => c.published || onTeamOf(c))), helps = myModComps().filter(k => !mine.includes(k));
    const card = c => `<a class="card ev" href="#/c/${c.id}/info"><div class="band"></div><div class="in"><h3>${G.esc(c.name)} ${c.published ? '' : '<span class="pill w">draft</span>'}${G.regPill(c)}</h3><div class="sub">${G.dateStr(c) || 'Dates coming soon'}${c.location ? ' \u00b7 ' + G.esc(c.location) : ''}</div></div></a>`;
    const groups = comps().map(k => ({k, evs: vis.filter(c => c.compId === k.id)})).filter(g => g.evs.length || mine.includes(g.k));
    const loose = vis.filter(c => !c.compId || !compById(c.compId));
    // Each competition: its Season dropdown (Current, Future, Past; opens on Current), then that season's events.
    const compHTML = g => { const staff = !!G.user?.admin || isOrgOf(g.k.id), when = SEASONVIEW['h:' + g.k.id] || 'current';
      const evs = g.evs.filter(c => { const se = seasonById(contestSeasonId(c)); return staff || onTeamOf(c) || !se || se.published; });
      const sg = seasonGroups(g.k.id, evs, when, staff), several = sg.length > 1 || sg.some(x => x.season);
      return `${seasonsOf(g.k.id).length ? seasonPicker('h:' + g.k.id, when) : ''}${sg.map(x => (several ? seasonHead(x.season) : '') + seasonBody('h:' + g.k.id, x, doneOr(card, when))).join('') || `<p class="muted">${seasonsOf(g.k.id).length ? `No ${when} events.` : 'No events yet.'}</p>`}`; };
    const latest = latestHTML(CONTESTS.filter(c => c.published && seasonById(contestSeasonId(c))?.published !== false), draw);
    G.app.innerHTML = `${latest ? '<div class="homecols"><div>' : ''}${nextEventBox(G, CONTESTS)}<h1>Events</h1>${mine.length && !G.user?.admin ? `<p class="sub">You organize ${mine.map(k => `<a href="#/k/${k.id}">${G.esc(k.name)}</a>`).join(', ')}.</p>` : ''}${helps.length && !G.user?.admin ? `<p class="sub">You help run ${helps.map(k => G.esc(k.name)).join(', ')} as a moderator. Open an event and use its Manage tab.</p>` : ''}
      ${groups.map(g => `<div class="compgrp"><div class="row" style="justify-content:space-between;align-items:baseline"><h2><a href="#/k/${g.k.id}">${G.esc(g.k.name)}</a></h2>${mine.includes(g.k) ? `<a class="btn sm" href="#/k/${g.k.id}">Manage</a>` : ''}</div>${compHTML(g)}</div>`).join('')}
      ${loose.length ? `${groups.length ? '<h2>Other events</h2>' : ''}${loose.map(doneOr(card)).join('')}` : ''}
      ${!vis.length && !groups.length ? '<div class="empty">No events yet.</div>' : ''}
      ${practiceHome()}
      ${G.user?.admin ? '<button class="btn pri" data-a="newc">+ New event</button> ' : ''}${latest ? `</div>${latest}</div>` : ''}
      <div class="card applycta"><b>Run RC crawling events?</b> Set up your own competition on Switchback: registration, check-in, judging and live results. <a href="#/apply">Apply to run a competition</a></div>`;
    followNext(G, () => CONTESTS);
  };
  stopNext(); draw(); G.unsubs.push(stopNext, onContests(draw)); G.unsubs.push(onComps(draw));
}
// from = the event its courses were copied from; their Crawlagon links are kept apart from the event (lib/courselinks.js).
async function newContest(base = {}, from = '') {
  const id = G.slug('contest') + '-' + G.uid8();
  const {courses, links: onEvent} = pullLinks(base.courses), links = from ? {...(await G.db.get(linksPath(from)).catch(() => null))?.links, ...onEvent} : onEvent;
  if (base.courses) base = {...base, courses, courseOpenAt: {date: '', time: base.courseOpenAt?.time || OPEN_TIME}};
  await G.db.set('contests/' + id, {name: 'New event', location: '', about: '', published: false, regOpen: false,
    dates: [{date: '', label: 'Contest day'}], courses: [{id: 'c1', name: 'Course 1'}, {id: 'c2', name: 'Course 2'}],
    classes: [], generalRules: '', playlistUrl: '', timeLimitSec: 180, timePenalty: 10, penaltyNote: '', requireTech: false, deckSize: 2, judgesPerRun: 2,
    scoreButtons: [{id: 'b1', label: 'Gate touch', pts: 1}, {id: 'b2', label: 'Missed gate', pts: 5}, {id: 'b3', label: 'Rescue / hand touch', pts: 3}], createdBy: G.user.uid, ...base, published: false, regOpen: false, dates: [], start: '', end: '', tz: base.tz || G.browserTz(), regMode: 'auto', regOpenAt: {date: '', time: ''}, regCloseAt: {date: '', time: ''}, regFrom: 0, regUntil: 0, regAnnounced: 0}, false);
  if (Object.keys(links).length) await G.db.set(linksPath(id), {links, from: 0}, false);   // no dates yet: saving Setup works out when they open
  // A competition's default prize plan starts the new event's prize table.
  const plan = base.compId && compById(base.compId)?.defaultPrizePlan;
  if (plan) { try { const r = await applyPlan(G.db, plan, id, {classes: base.classes || []}); if (r.added) G.toast(`Started with ${r.added} prize${r.added === 1 ? '' : 's'} from the competition's prize plan.`); } catch (e) {} }
  location.hash = `#/c/${id}/setup`;
}

export {CONTESTS, watchContests, tellContests, onContests, listPage, newContest};
