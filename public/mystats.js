import {eventStart} from './lib/regwindow.js';
import {initMyEvents, enteredEvents, sharedRead, forgetEvents, showHTML, oneAtATime, newVisit} from './myevents.js';
import {fmtTime} from './lib/scoring.js';
import {pedigreeFrom, mergePedigree, pedigreeLine, recordOf, recordTotals, ownerMark} from './lib/pedigree.js';
import {myLines, driversOf, summary, compareTrucks, truckTitles, runReport, finished, MIN_RUNS} from './lib/driverstats.js';
import {cardPage, refreshCard} from './drivercard.js';
import {rivalsPage} from './rivals.js';
import {announced} from './lib/awards.js';
import {driverBadges, badgeLines, badgeNews, KEEPER} from './lib/badges.js';
import {initGoalSetup, loadGoals, loadSetups, goalsHTML, setupHTML, formOpen, closeForm} from './goalsetup.js';
// My stats (#/me/stats), badges (#/me/badges), goals (#/me/goals), truck comparison (#/me/trucks), one truck's history (#/me/truck/{carId}) and run reports (#/me/run/{cid}/{classId}/{runId}).
// Everything comes from contests/{cid}/results (see lib/driverstats.js), so only classes whose results are final count.
// Private: a signed-in person sees their own runs and their youth drivers' runs, nobody else's.
let G = {}, AT = '', NEWS = {}, D = null, V = {driver: '', season: '', cls: '', a: '', b: ''};
export function initMyStats(deps) {
  G = deps; initMyEvents(deps);
  addEventListener('hashchange', () => { if (location.hash !== AT) AT = ''; });
  document.addEventListener('change', e => { const t = e.target.closest('[data-dst]'); if (!t || !D) return; V[t.dataset.dst] = t.value; if (t.dataset.dst === 'driver') { V.cls = V.a = V.b = ''; closeForm(); } draw(); });
  initGoalSetup(deps, {data: () => D, draw, driver: () => ({key: V.driver.slice(D.uid.length + 1), lines: D.lines.filter(l => l.driver === V.driver)})});
}
const esc = s => G.esc(s), $ = s => document.querySelector(s);
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
const pts = n => `${n} point${Math.abs(n) === 1 ? '' : 's'}`, one = n => String(Math.round(n * 10) / 10), clock = ms => ms == null ? '\u2014' : fmtTime(ms).replace(/\.\d$/, '');

const titleEntry = (t, driver) => ({kind: 'title', event: t.scope, cls: t.cls, date: String(t.date).slice(0, 10), co: t.co, driver});
const titlesFor = async (uid, events) => { try { return await G.titles(uid, events.map(e => e.contest.id)); } catch (e) { return []; } };
// What a truck takes along when it changes owner, besides its podiums: its titles and this owner's totals with it.
export async function truckHistory(uid, carId, driver) {
  const events = await enteredEvents(uid), lines = myLines(events, uid), mine = lines.filter(l => l.carId === carId);
  const rec = recordOf(summary(mine), {uid, carId, date: mine.at(-1)?.date, driver});
  return [...truckTitles(await titlesFor(uid, events), lines, carId).map(t => titleEntry(t, driver)), ...(rec ? [rec] : [])];
}

// Everything badges need besides the runs. Which badges the driver has already seen is kept in their own private profile
// (profiles/{uid}/private/badges = {seen: {driver: {badge: level}}}), so new ones are marked and a lost one is explained.
async function badgeData(uid, events) {
  const seenRead = G.db().get(`profiles/${uid}/private/badges`).catch(() => undefined), old = [...events].reverse(), today = G.today();
  const ev = e => ({cid: e.contest.id, event: e.contest.name || '', date: e.date}), shine = [];
  // Show & Shine wins are on the event itself; for "entered", the first entry is enough (entries carry a photo).
  old.forEach(e => { if (e.contest.vote?.state === 'done' && Object.values(e.contest.vote.winnerTrucks || {}).some(t => t?.uid === uid)) shine.push({...ev(e), win: true}); });
  // Oldest first, four at a time, and no further than the first one found.
  const ask = old.filter(e => e.entry && e.date && e.date <= today && !(shine[0] && shine[0].date <= e.date));
  for (let i = 0; i < ask.length; i += 4) {
    const some = ask.slice(i, i + 4), got = await Promise.all(some.map(e => sharedRead(uid, 'shine ' + e.contest.id, async () => !!await G.db().get(`contests/${e.contest.id}/ssEntries/${uid}`), 300e3).catch(() => { events.missed = true; return false; })));
    const k = got.indexOf(true); if (k >= 0) { shine.unshift(ev(some[k])); break; }
  }
  const judged = old.map(e => ({...ev(e), n: e.results.reduce((t, d) => t + (Number(d.judges?.[uid]) || 0), 0)}));
  const seenDoc = await seenRead, had = seenDoc?.seen || {};
  return {had, canSave: seenDoc !== undefined && navigator.onLine !== false, shine, judged, seasons: seasonsHeld()};
}

// Everything the account holder's own driver card can show (never a youth driver's results).
export async function ownStats(uid) {
  const events = await enteredEvents(uid, true), lines = myLines(events, uid).filter(l => l.driver === uid + '#self'), [X, all] = await Promise.all([badgeData(uid, events), titlesFor(uid, events)]);
  const titles = all.filter(t => t.driver === uid + '#self');
  return {lines, titles, shine: X.shine, missed: events.missed, entries: events.map(e => e.entry).filter(Boolean), badges: driverBadges({lines: badgeLines(lines, events), titles, seasons: X.seasons, shine: X.shine, judged: X.judged, self: true})};
}

// Which events of each season have been run (a class marked final), and whether the season is over.
function seasonsHeld() {
  const seasons = {};
  G.contests().forEach(c => { const id = G.seasonKey(c); if (!id || c.countsSeason === false || c.published === false || !Object.values(c.prizeFinal || {}).some(Boolean)) return;
    (seasons[id] = seasons[id] || {over: G.seasonOver(id), held: []}).held.push(c.id); });
  return seasons;
}

const HEADS = {stats: 'My stats', badges: 'Badges', goals: 'Goals', trucks: 'Compare trucks', card: 'Driver card', rivals: 'Rivals'};
export async function statsPage(app, p, unsubs) {
  const user = G.user();
  if (!user) { D = null; forgetEvents(); app.innerHTML = '<div class="card"><h1>My stats</h1><p>Sign in to see your stats.</p><a class="btn pri" href="#/signin">Sign in</a></div>'; return; }
  const here = location.hash, page = p[1], uid = user.uid; if (D?.uid !== uid) { D = null; V = {driver: '', season: '', cls: '', a: '', b: ''}; }
  V.page = page; V.run = p.slice(2);
  if (AT !== here) { window.scrollTo(0, 0); NEWS = {}; closeForm(); newVisit(); if (D) D.fresh = false; }   // a new visit, perhaps opened from far down another page
  AT = here;
  if (page === 'card') return cardPage(app, unsubs, `${back('#/me', 'My garage')}<h1>Driver card</h1>${tabs('card')}`);
  if (page === 'rivals') return rivalsPage(app, unsubs, `${back('#/me', 'My garage')}<h1>Rivals</h1>${tabs('rivals')}`);
  // What was loaded before shows at once, on every tab, and is checked again behind it.
  if (D) draw(); else app.innerHTML = HEADS[page] ? `${back('#/me', 'My garage')}<h1>${HEADS[page]}</h1>${tabs(page)}<p class="muted">Loading\u2026</p>` : '<div class="card"><h1>My stats</h1><p class="muted">Loading\u2026</p></div>';
  let left = false;
  const load = oneAtATime(async () => {
    if (!G.contestsReady()) return;
    const carId = page === 'truck' ? V.run[0] : '', still = () => !left && location.hash === here && G.user()?.uid === uid;
    const had = {goals: D?.goals, setups: D?.carId === carId ? D?.setups : undefined};
    const wait = [enteredEvents(uid, page === 'badges'), page === 'goals' ? loadGoals(uid) : null, carId ? G.db().get(`profiles/${uid}/cars/${carId}`).catch(() => null) : null, carId ? loadSetups(uid, carId) : null];
    const show = () => { if (!formOpen()) draw(); };   // never redraw over something they're typing
    const [events, goals, car, setups] = await Promise.all(wait);
    if (!still()) return;
    // Something they changed here while this was loading stays; a list that didn't load leaves the one from before.
    const keep = (now, was, got) => now !== was ? now : got ?? was ?? null;
    const next = {...D, uid, events, lines: myLines(events, uid)};
    if (page === 'goals') next.goals = keep(D?.goals, had.goals, goals);
    if (carId) Object.assign(next, {car, carId, setups: keep(D?.carId === carId ? D.setups : undefined, had.setups, setups)});
    if (['truck', 'badges'].includes(page)) {
      if (carId) { D = next; show(); }   // the truck's runs first; its titles take longer
      const [titles, extra] = await Promise.all([titlesFor(uid, events), page === 'badges' ? badgeData(uid, events) : null]);
      if (!still()) return;
      if (carId) D = {...D, titles}; else Object.assign(next, {titles, extra, fresh: true});
    }
    if (!carId) D = next;
    show();
    refreshCard(uid).catch(() => {});
  });
  let t = null; const soon = () => { clearTimeout(t); t = setTimeout(() => load().catch(() => {}), 150); };
  unsubs.push(G.onContests(soon), G.onComps(soon), () => { clearTimeout(t); left = true; });
  await load();
}

function draw() {
  const app = $('#app'); if (!app || !D || !/^#\/me\/(stats|badges|goals|trucks?|run)/.test(location.hash)) return;
  showHTML(app, V.page === 'badges' ? badgesHTML() : V.page === 'goals' ? goalsPage() : V.page === 'run' ? runHTML() : V.page === 'truck' ? truckHTML() : V.page === 'trucks' ? trucksHTML() : statsHTML());
}
const back = (href, label) => `<p><a href="${href}">\u2190 ${label}</a></p>`;
const tabs = on => `<div class="tabs"><a class="tab ${on === 'stats' ? 'on' : ''}" href="#/me/stats">Stats</a><a class="tab ${on === 'badges' ? 'on' : ''}" href="#/me/badges">Badges</a><a class="tab ${on === 'goals' ? 'on' : ''}" href="#/me/goals">Goals</a><a class="tab ${on === 'trucks' ? 'on' : ''}" href="#/me/trucks">Compare trucks</a><a class="tab ${on === 'rivals' ? 'on' : ''}" href="#/me/rivals">Rivals</a><a class="tab ${on === 'card' ? 'on' : ''}" href="#/me/card">Driver card</a></div>`;
const pick = (key, label, opts, val) => `<label class="ms-pick"><span class="sub">${label}</span><select data-dst="${key}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === val ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const empty = '<div class="card"><p><b>No results yet.</b></p><p class="sub">Your stats start with your first scored run. Runs count once the organizer marks that class\u2019s results final.</p></div>';

// The driver, season and class pickers, and the runs they leave. Season views skip fun runs; the career view has everything.
function filtered(withClass = true) {
  const drivers = driversOf(D.lines, 'Me'); if (!drivers.some(d => d.id === V.driver)) V.driver = drivers[0]?.id || '';
  const mine = D.lines.filter(l => l.driver === V.driver), seasons = [];
  [...mine].reverse().forEach(l => { if (l.season && !l.fun && !seasons.includes(l.season)) seasons.push(l.season); });
  if (V.season !== 'all' && !seasons.includes(V.season)) V.season = seasons[0] || 'all';
  const inSeason = mine.filter(l => V.season === 'all' || (l.season === V.season && !l.fun)), classes = [...new Set(inSeason.map(l => l.cls))].sort();
  if (!classes.includes(V.cls)) V.cls = '';
  const lines = inSeason.filter(l => !withClass || !V.cls || l.cls === V.cls);
  const html = `<div class="row wrap ms-picks">${drivers.length > 1 ? pick('driver', 'Driver', drivers.map(d => [d.id, d.name]), V.driver) : ''}${pick('season', 'Season', [...seasons.map(s => [s, G.seasonName(s) || 'Season']), ['all', 'Career']], V.season)}${withClass && classes.length > 1 ? pick('cls', 'Class', [['', 'All classes'], ...classes.map(c => [c, c])], V.cls) : ''}</div>`;
  return {lines, html};
}
const tile = (v, l) => `<div class="ms-tile"><b>${v}</b><span>${l}</span></div>`;
const fieldBig = s => s.others ? (s.runs >= 5 ? Math.round(s.field * 100) + '%' : `${s.beat} of ${s.others}`) : '\u2014';
const runHref = l => `#/me/run/${l.cid}/${l.classId}/${l.runId}`;

function trend(lines) {
  const l = lines.filter(x => x.others).slice(-20); if (new Set(l.map(x => x.cid)).size < 3) return '<p class="sub">The trend chart starts after three events.</p>';
  const W = 320, H = 84, step = W / l.length, bw = Math.min(24, step - 4);
  return `<svg class="ms-trend" viewBox="0 0 ${W} ${H + 18}" role="img" aria-label="Field beaten in each run, oldest first. The numbers are in the run list below.">
    ${[0, 0.5, 1].map(v => `<line x1="0" x2="${W}" y1="${H - v * (H - 14)}" y2="${H - v * (H - 14)}"/>`).join('')}
    ${l.map((x, i) => { const v = x.beat / x.others, h = Math.max(2, v * (H - 14)), cx = i * step + step / 2;
      return `<a href="${runHref(x)}"><title>${esc(x.event)}, ${esc(x.cls)}: ${ord(x.place)}, ahead of ${x.beat} of ${x.others}</title><rect class="hit" x="${i * step}" y="0" width="${step}" height="${H}"/><rect x="${cx - bw / 2}" y="${H - h}" width="${bw}" height="${h}" rx="3"/>${i === 0 || i === l.length - 1 ? `<text x="${cx}" y="${H - h - 3}" text-anchor="middle">${Math.round(v * 100)}%</text>` : ''}</a>`; }).join('')}
    <text x="0" y="${H + 14}">Oldest</text><text x="${W}" y="${H + 14}" text-anchor="end">Latest</text></svg>`;
}
function penaltyBars(s) {
  if (!s.penalties.length) return '<p>No penalties. Clean driving!</p>';
  const max = s.penalties[0].pts;
  return s.penalties.map(p => `<div class="ms-bar"><span>${esc(p.name)}<i>${p.n} time${p.n === 1 ? '' : 's'}</i></span><div><b style="width:${Math.max(3, Math.round(p.pts / max * 100))}%"></b></div><em>+${p.pts}</em></div>`).join('')
    + (s.penalties.length > 1 ? `<p class="note"><b>Focus:</b> ${esc(s.penalties[0].name)} is ${Math.round(s.penalties[0].pts / s.penaltyPts * 100)}% of your penalty points.</p>` : '');
}
const runCard = (l, who) => `<a class="card ms-run" href="${runHref(l)}"><span class="grow"><b>${esc(l.event)}</b><span class="sub">${esc([l.cls, who ? (l.driver.endsWith('#self') ? '' : l.name.replace(/\s*\([^()]*\)\s*$/, '')) : l.carName].filter(Boolean).join(' \u00b7 '))}${l.fun ? ' \u00b7 fun run' : ''}</span></span><span class="ms-r"><b>${ord(l.place)}</b><span class="sub">${l.total} pts${l.others ? ` \u00b7 beat ${l.beat} of ${l.others}` : ''}</span></span></a>`;
function statsHTML() {
  const head = `${back('#/me', 'My garage')}<h1>My stats</h1>${tabs('stats')}`; if (!D.lines.length) return head + empty;
  const {lines, html} = filtered(), s = summary(lines);
  const won = G.seasons().flatMap(se => announced(se).filter(a => a.winners.some(w => w.driver === V.driver)).map(a => `<div class="ms-line"><span>${esc(se.name)}</span><b>${a.name}</b></div>`)).join('');
  return `${head}${html}
    <div class="ms-tiles">${tile(s.events, s.events === 1 ? 'event' : 'events')}${tile(s.runs, s.runs === 1 ? 'run' : 'runs')}${tile(s.wins, s.wins === 1 ? 'win' : 'wins')}${tile(s.podiums, s.podiums === 1 ? 'podium' : 'podiums')}</div>
    <div class="card"><h3>Field beaten</h3><div class="row ms-head"><span class="ms-big">${fieldBig(s)}</span><span class="sub grow">${s.others ? `You finished ahead of ${s.beat} of the ${s.others} drivers you faced, adding up every run.` : 'Nobody else has raced in your classes yet.'}</span></div>${trend(lines)}</div>
    <div class="card"><h3>What costs you points</h3><p class="sub">Penalty points over ${s.runs} run${s.runs === 1 ? '' : 's'}</p>${penaltyBars(s)}</div>
    <div class="card"><h3>More numbers</h3>${[['Best finish', s.bestPlace ? ord(s.bestPlace) : '\u2014'], ['Average finish', s.avgPlace ? one(s.avgPlace) : '\u2014'], ['Finished runs', `${s.finished} of ${s.runs}`], ['Clean runs (no penalties)', `${s.clean} of ${s.runs}`], ['Average drive time', clock(s.avgTimeMs)]].map(([l, v]) => `<div class="ms-line"><span>${l}</span><b>${v}</b></div>`).join('')}</div>
    ${won ? `<div class="card"><h3>Season awards</h3>${won}</div>` : ''}
    <h2>Runs</h2>${[...lines].reverse().map(l => runCard(l)).join('')}`;
}

const when = a => a ? [a.event, a.date && new Date(a.date + 'T12:00:00').toLocaleDateString('en-US', {month: 'short', year: 'numeric'})].filter(Boolean).join(', ') : '';
// Drivers to pick from when a page works without results too: always the account holder, then each youth driver with runs.
function pickDriver() {
  const self = D.uid + '#self', drivers = driversOf(D.lines, 'Me'); if (!drivers.some(d => d.self)) drivers.unshift({id: self, self: true, name: 'Me'});
  if (!drivers.some(d => d.id === V.driver)) V.driver = self;
  return drivers.length > 1 ? `<div class="row ms-picks">${pick('driver', 'Driver', drivers.map(d => [d.id, d.name]), V.driver)}</div>` : '';
}
function goalsPage() {
  const head = `${back('#/me', 'My garage')}<h1>Goals</h1>${tabs('goals')}`; if (D.goals === undefined) return head + '<p class="muted">Loading\u2026</p>';
  return head + pickDriver() + goalsHTML(D.goals, seasonsHeld());
}
function badgesHTML() {
  const head = `${back('#/me', 'My garage')}<h1>Badges</h1>${tabs('badges')}`, X = D.extra; if (!X) return head + '<p class="muted">Loading\u2026</p>';
  const picker = pickDriver(), me = V.driver === D.uid + '#self', key = V.driver.slice(D.uid.length + 1);
  const list = driverBadges({lines: badgeLines(D.lines.filter(l => l.driver === V.driver), D.events), titles: D.titles.filter(t => t.driver === V.driver), seasons: X.seasons, shine: X.shine, judged: X.judged, self: me});
  // Compare with what they saw last time, once per visit. A half-loaded page never says a badge is gone.
  // A page still showing what was loaded before waits for the check behind it.
  const news = D.fresh ? NEWS[key] = NEWS[key] || badgeNews(list, X.had[key]) : {fresh: [], lost: [], saved: true};
  if (!news.saved && X.canSave && !D.events.missed) { news.saved = true;
    if (news.fresh.length || news.lost.length) { X.had[key] = news.seen; G.db().set(`profiles/${D.uid}/private/badges`, {seen: X.had}, false).catch(() => {}); } }
  const lost = D.events.missed ? [] : list.filter(b => news.lost.includes(b.id)), n = list.filter(b => b.got).length;
  const card = b => { const lv = b.id === 'keeper' && b.level ? ` ${KEEPER[b.level - 1].toLocaleString('en-US')}` : '', more = b.id === 'keeper' && b.level && b.level < KEEPER.length, bar = (!b.got && b.of > 1) || more;
    return `<div class="bdg ${b.got ? 'got' : ''}"><span class="bdg-m" aria-hidden="true">${b.got ? '\u2605' : '\u{1F512}'}</span><div class="grow"><b>${esc(b.name)}${lv}</b>${b.got && news.fresh.includes(b.id) ? ' <span class="pill">New</span>' : ''}<div class="sub">${esc(b.how)}</div>
      ${b.got ? `<div class="sub bdg-at">Unlocked: ${esc(when(b.at))}</div>` : b.note ? `<div class="sub">${esc(b.note)}</div>` : ''}${bar ? `<div class="bdg-p"><i style="width:${Math.round(Math.min(1, b.n / b.of) * 100)}%"></i></div><div class="sub">${b.n} of ${b.of.toLocaleString('en-US')}</div>` : ''}</div></div>`; };
  return `${head}${picker}
    ${lost.length ? `<p class="note"><b>${lost.map(b => esc(b.name)).join(', ')}:</b> ${lost.length > 1 ? 'these changed' : 'this changed'} because a score was corrected or a class was reopened. If the final results still earn it, it comes back by itself.</p>` : ''}
    ${D.events.missed ? '<p class="note">Some events didn\u2019t load, so a badge may be missing here. Check your connection and open this page again.</p>' : ''}
    <div class="card row ms-head"><span class="ms-big">${n} of ${list.length}</span><span class="sub grow">badges unlocked. They come from judged results, once a class is final.</span></div>
    ${[...new Set(list.map(b => b.group))].map(g => `<h2>${g}</h2><div class="bdgs">${list.filter(b => b.group === g).map(card).join('')}</div>`).join('')}`;
}

// One truck's whole story: this garage's runs with it plus what earlier owners' records brought along.
function truckHTML() {
  const id = V.run[0], head = back('#/me', 'My garage'); if (D.carId !== id) return head + '<h1>Truck history</h1><p class="muted">Loading\u2026</p>';
  const c = D.car, lines = D.lines.filter(l => l.carId === id), last = lines.at(-1);
  if (!c && !last) return head + '<h1>Truck history</h1><div class="card"><p>This truck isn\u2019t in your garage.</p></div>';
  const me = summary(lines), had = recordTotals(c?.pedigree, ownerMark(D.uid, id)), KEYS = ['events', 'runs', 'wins', 'podiums', 'finished', 'beat', 'others'];
  const all = Object.fromEntries(KEYS.map(k => [k, me[k] + (had?.[k] || 0)]));
  const byId = new Map(D.events.map(e => [e.contest.id, e])), rows = lines.map(l => ({carId: id, place: l.place, of: byId.get(l.cid)?.results.find(d => d.classId === l.classId)?.rows.length || 0, class: l.cls, c: byId.get(l.cid)?.contest}));
  const won = mergePedigree(c?.pedigree, [...pedigreeFrom(rows, c ? G.contests() : [], id, 'you', eventStart), ...truckTitles(D.titles, D.lines, id).map(t => titleEntry(t, 'you'))]).filter(p => p.kind !== 'record');
  const num = c?.number || last?.carNumber, field = s => s.others ? (s.runs >= 5 ? Math.round(s.beat / s.others * 100) + '%' : `${s.beat} of ${s.others}`) : '\u2014';
  const LINES = [['Events', s => s.events], ['Runs', s => s.runs], ['Finished runs', s => s.finished], ['Podiums', s => s.podiums], ['Wins', s => s.wins], ['Field beaten', field]];
  return `${head}<h1>${num ? `#${esc(num)} ` : ''}${esc(c?.name || last.carName || 'Truck')}</h1><p class="sub">${esc([c?.model, c?.scale || last?.scale].filter(Boolean).join(' \u00b7 '))}</p>
    ${c ? '' : '<p class="note">This truck isn\u2019t in your garage any more. These are the results you had with it.</p>'}
    <div class="ms-tiles">${tile(all.events, all.events === 1 ? 'event' : 'events')}${tile(all.runs, all.runs === 1 ? 'run' : 'runs')}${tile(all.wins, all.wins === 1 ? 'win' : 'wins')}${tile(all.podiums, all.podiums === 1 ? 'podium' : 'podiums')}</div>
    ${!all.runs ? '<div class="card"><p><b>No results yet.</b></p><p class="sub">Pick this truck when you register. Its history starts once those results are final.</p></div>'
      : had ? `<div class="card"><h3>Who ran it</h3><table class="ms-own"><thead><tr><td></td><th scope="col">You</th><th scope="col">Before you</th><th scope="col">Total</th></tr></thead><tbody>${LINES.map(([l, f]) => `<tr><th scope="row">${l}</th><td>${f(me)}</td><td>${f(had)}</td><td><b>${f(all)}</b></td></tr>`).join('')}</tbody></table></div>`
      : `<div class="card"><h3>Record</h3>${[['Field beaten', field(me)], ['Finished runs', `${me.finished} of ${me.runs}`], ['Clean runs (no penalties)', `${me.clean} of ${me.runs}`], ['Best finish', ord(me.bestPlace)]].map(([l, v]) => `<div class="ms-line"><span>${l}</span><b>${v}</b></div>`).join('')}</div>`}
    ${won.length ? `<div class="card"><h3>Trophies</h3>${won.map(p => `<div class="ms-line"><span>${esc(pedigreeLine(p))}</span></div>`).join('')}</div>` : ''}
    ${setupHTML(D.setups, lines, !!c)}
    ${lines.length ? `<h2>${had ? 'Your runs' : 'Runs'}</h2>${[...lines].reverse().map(l => runCard(l, true)).join('')}` : ''}`;
}

function trucksHTML() {
  const head = `${back('#/me', 'My garage')}<h1>Compare trucks</h1>${tabs('trucks')}`; if (!D.lines.length) return head + empty;
  const {lines, html} = filtered(false), T = new Map();
  lines.forEach(l => { if (l.carId) T.set(l.carId, {id: l.carId, name: l.carName || 'Truck', num: l.carNumber, scale: l.scale, lines: [...(T.get(l.carId)?.lines || []), l]}); });
  const list = [...T.values()].sort((a, b) => b.lines.length - a.lines.length || a.name.localeCompare(b.name));
  if (list.length < 2) return `${head}${html}<div class="card"><p><b>${list.length ? 'Only one of your trucks has' : 'None of your trucks have'} results here.</b></p><p class="sub">Pick a truck from your garage when you register, and it builds its own record. Two trucks with results can be compared.</p></div>`;
  if (!T.has(V.a)) V.a = list.find(t => t.id !== V.b).id; if (!T.has(V.b) || V.b === V.a) V.b = list.find(t => t.id !== V.a).id;
  const A = T.get(V.a), B = T.get(V.b), a = summary(A.lines), b = summary(B.lines), c = compareTrucks(a, b);
  const show = (id, s) => ({runs: s.runs, wins: s.wins, podiums: `${s.podiums} of ${s.runs}`, field: fieldBig(s), pen: one(s.penaltyPerRun || 0), fin: `${s.finished} of ${s.runs}`, time: clock(s.avgTimeMs)})[id];
  const cell = (r, side, s) => `<td class="${r.better === side ? 'best' : ''}">${show(r.id, s)}${r.better === side ? '<span class="ms-vh"> (better)</span>' : ''}</td>`;
  const f = c.rows.find(r => r.id === 'field').better, opts = other => list.filter(t => t.id !== other).map(t => [t.id, (t.num ? '#' + t.num + ' ' : '') + t.name]);
  const note = !c.enough ? `Each truck needs ${MIN_RUNS} runs before one can be called better.` : f ? `<b>${esc((f === 'a' ? A : B).name)} is your stronger truck so far,</b> going by field beaten.` : 'These two are even so far, going by field beaten.';
  return `${head}${html}<div class="card"><div class="row ms-vs">${pick('a', 'Truck', opts(V.b), V.a)}${pick('b', 'Against', opts(V.a), V.b)}</div>
    <table class="ms-cmp"><tbody>${c.rows.map(r => `<tr>${cell(r, 'a', a)}<th scope="row">${r.label}</th>${cell(r, 'b', b)}</tr>`).join('')}</tbody></table></div><p class="note">${note}</p>`;
}

function runHTML() {
  const [cid, classId, runId] = V.run, l = D.lines.find(x => x.cid === cid && x.classId === classId && x.runId === runId);
  const head = back('#/me/stats', 'My stats') + '<h1>Run report</h1>';
  if (!l) return head + '<div class="card"><p>This run isn\u2019t in your results. If the class was reopened, it comes back once the results are final again.</p></div>';
  const rows = D.events.find(e => e.contest.id === cid)?.results.find(d => d.classId === classId)?.rows || [], r = runReport(l, rows);
  const by = g => g.pts ? pts(g.pts) : g.ms ? `${(g.ms / 1000).toFixed(1)} seconds` : 'nothing';
  const gap = r.behind ? (r.behind.pts || r.behind.ms ? `${by(r.behind)} behind the winner` : 'Tied with the winner') : r.ahead ? `Won by ${by(r.ahead)}` : l.others ? 'Shared the win' : 'The only run in the class';
  const items = l.buttons.filter(b => l.counts[b.id]).map(b => [`${b.label} \u00d7 ${l.counts[b.id]}`, b.pts * l.counts[b.id]]), extra = l.total - items.reduce((t, x) => t + x[1], 0);
  if (extra) items.push([l.pointOut ? 'Point out' : l.timedOut ? 'Out of time' : 'Adjustment', extra]);
  const lab = Object.fromEntries(l.buttons.map(b => [b.id, b])), marks = l.marks.filter(m => lab[m.b]?.pts > 0), end = Math.max(l.timeMs || 0, ...marks.map(m => m.t), 1);
  const missing = l.buttons.filter(b => b.pts > 0).reduce((n, b) => n + (l.counts[b.id] || 0), 0) - marks.length;
  const what = r.whatIf ? `<b>What if:</b> with one less \u201c${esc(r.whatIf.label)}\u201d you would have finished ${ord(r.whatIf.place)}${r.whatIf.onTime ? ', on the faster time' : ''}.`
    : l.pointOut ? 'This run ended on a point-out.' : l.timedOut ? 'This run ran out of time.' : r.worst && l.place > 1 ? `No single penalty changed your place. \u201c${esc(r.worst.label)}\u201d cost you the most: +${r.worst.pts}.` : !r.worst ? '<b>Clean run:</b> no penalties at all.' : '';
  return `${head}<p class="sub">${esc([l.event, l.cls, l.carName].filter(Boolean).join(' \u00b7 '))}${l.driver.endsWith('#self') ? '' : ' \u00b7 ' + esc(l.name.replace(/\s*\([^()]*\)\s*$/, ''))}</p>
    <div class="card row ms-head"><span class="ms-big">${ord(l.place)}</span><span class="grow">of ${r.of} run${r.of === 1 ? '' : 's'}<span class="sub ms-block">${gap}</span></span></div>
    <div class="card"><h3>Your score</h3>${items.map(([a, b]) => `<div class="ms-line"><span>${esc(a)}</span><b>${b > 0 ? '+' : ''}${b}</b></div>`).join('')}<div class="ms-line ms-total"><span>Total \u00b7 ${fmtTime(l.timeMs)}</span><b>${pts(l.total)}</b></div>${l.pauses ? `<p class="sub">${l.pauses} time out${l.pauses > 1 ? 's' : ''} taken.</p>` : ''}</div>
    ${marks.length ? `<div class="card"><h3>When penalties happened</h3><div class="ms-tl" aria-hidden="true">${marks.map(m => `<i style="left:${m.t / end * 100}%"></i>`).join('')}</div><div class="row sub" style="justify-content:space-between" aria-hidden="true"><span>Start</span><span>${clock(end)}</span></div>${marks.map(m => `<div class="ms-line"><span>${clock(m.t)}</span><b>${esc(lab[m.b].label)}${m.g ? `, gate ${Number(m.g)}` : ''}</b></div>`).join('')}${missing > 0 ? `<p class="sub">${missing} more ${missing === 1 ? 'was' : 'were'} added without a time.</p>` : ''}</div>` : ''}
    ${what ? `<p class="note">${what}</p>` : ''}<p><a class="btn" href="#/c/${esc(cid)}/results">Full class results</a></p>`;
}
export const runLink = (cid, classId, runId) => `#/me/run/${cid}/${classId}/${runId}`;
