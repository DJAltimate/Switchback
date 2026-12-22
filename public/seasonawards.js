// Season awards under the standings: Most Improved, Cleanest Driver and Iron Crawler. Organizers see who leads and
// announce the winners once the season is over; everyone else only sees what was announced.
import {AWARDS, MIN_IMPROVED, MIN_IRON, seasonAwards, announced, stillRight} from './lib/awards.js';
let G = {}, NOW = null;   // NOW = what the organizer's card shows: {se, list}

export function initSeasonAwards(deps) { G = deps; document.addEventListener('click', click); }

// over: the season has ended or is marked final. missed: an event's results didn't load.
export function awardsBox(se, events, {staff, over, missed}) {
  const esc = G.esc, done = announced(se), names = w => w.map(x => esc(x.name)).join(', '); NOW = null;
  if (!staff) return done.length ? `<div class="card saw"><h3>Season awards</h3>${done.map(a => `<div class="saw-a"><b>${a.name}:</b> ${names(a.winners)}<div class="sub">${a.what}</div></div>`).join('')}</div>` : '';
  if (!done.length && events.length < MIN_IRON) return '';
  const r = seasonAwards(events, {minPct: se.minPct}), can = over && !missed; NOW = {se, r};
  const btn = (id, d, label) => `<button class="btn sm" data-saw="give" data-k="${id}" data-d="${esc(d)}">${label}</button>`;
  const one = a => {
    const got = done.find(x => x.id === a.id), list = r[a.id];
    const none = a.id === 'improved' ? `Nobody yet. It takes ${MIN_IMPROVED} events, and a better second half.` : a.id === 'iron' ? 'Nobody ran every event.' : 'Nobody has run enough events yet.';
    const body = got ? `<div class="row"><span class="grow">${names(got.winners)} <span class="pill">announced</span></span><button class="btn sm" data-saw="undo" data-k="${a.id}">Take back</button></div>${missed || stillRight(a, got.winners, list) ? '' : '<p class="sub warnline">The results changed since you announced this. Take it back to pick again.</p>'}`
      : !list.length ? `<p class="muted">${none}</p>`
      : a.all ? `<div class="row"><span class="grow">${names(list)}</span>${can ? btn(a.id, '', 'Announce') : ''}</div>`
      : list.slice(0, 3).map((x, i) => `<div class="row"><span class="grow">${i ? '' : '<b>'}${esc(x.name)}${i ? '' : '</b>'}<div class="sub">${esc(x.note)}</div></span>${can ? btn(a.id, x.driver, 'Announce') : ''}</div>`).join('');
    return `<div class="saw-a"><b>${a.name}</b><div class="sub">${a.what}</div>${body}</div>`;
  };
  return `<div class="card saw"><h3>Season awards</h3><p class="sub">${missed ? 'Some results didn\u2019t load, so nothing can be announced right now.' : over ? 'Only organizers see this until you announce a winner. The numbers are never shown to others.' : 'So far. Only organizers see this. You can announce winners once the season is over or marked final.'} ${`Drivers need ${r.need} event${r.need === 1 ? '' : 's'}.`}</p>${AWARDS.map(one).join('')}</div>`;
}

async function click(e) {
  const t = e.target.closest?.('[data-saw]'); if (!t || !NOW) return;
  const {se, r} = NOW, k = t.dataset.k, a = AWARDS.find(x => x.id === k); if (!a) return;
  const list = a.all ? r[k] : r[k].filter(x => x.driver === t.dataset.d), give = t.dataset.saw === 'give'; if (give && !list.length) return;
  if (give && !confirm(`Announce ${a.name}: ${list.map(x => x.name).join(', ')}? Everyone will see it under the standings.`)) return;
  t.disabled = true;
  try { await G.db().set('seasons/' + se.id, {honors: {[k]: give ? {winners: list.map(x => ({driver: x.driver, name: x.name})), at: Date.now()} : null}}); G.toast(give ? `${a.name} announced.` : `${a.name} taken back.`); }
  catch (x) { t.disabled = false; G.toast('Could not save: ' + (x.message || x)); }
}
