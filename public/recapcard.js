// Finished events on Home and competition pages: the winners card, the one-line rows and the Latest results section.
import {recapReady, isDone, latestResults, closeText} from './lib/recap.js';
import {eventDays} from './lib/regwindow.js';
let G = {};
export function initRecapCard(g) { G = g; }
const PHOTOS = {};   // "eventId/uid" -> the winning truck's photo ('' = none or still loading)
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, who = w => (w.num ? '#' + w.num + ' ' : '') + w.name;
const best = c => c.vote?.state === 'done' ? Object.entries(c.vote.winners || {}).filter(([, uid]) => uid).map(([scale, uid]) => ({scale, uid, t: c.vote.winnerTrucks?.[scale] || {}})) : [];
const draft = c => c.published ? '' : ' <span class="pill w">draft</span>';

export function winnersCard(c) {
  const r = c.recap, e = G.esc, close = closeText(r.close);
  const tiles = [[r.runs, r.runs === 1 ? 'run' : 'runs'], [r.drivers, r.drivers === 1 ? 'driver' : 'drivers'], ...(r.courses.length > 1 ? r.courses.map(x => [x.runs, x.name]) : [])];
  const fun = [r.gates === null ? '' : `<b>${r.gates.toLocaleString('en-US')}</b> gate${r.gates === 1 ? '' : 's'} cleared`, r.lava === null ? '' : `<b>${r.lava.toLocaleString('en-US')}</b> trip${r.lava === 1 ? '' : 's'} into the LAVA`, r.first ? `<b>${r.first}</b> first-time driver${r.first === 1 ? '' : 's'}` : '', close ? `closest finish <b>${e(close)}</b>` : ''].filter(Boolean);
  return `<div class="card ev rcp" data-rcp="${e(c.id)}"><div class="band"></div><div class="in"><h3><a href="#/c/${e(c.id)}/results">${e(c.name)}</a>${draft(c)}</h3><div class="sub">${e([G.dateStr(c), 'completed'].filter(Boolean).join(' \u00b7 '))}</div>
    <div class="rcp-t">${tiles.map(([n, l]) => `<div><b>${n}</b><span>${e(l)}</span></div>`).join('')}</div>
    <div class="rcp-w">${r.classes.map(k => `<div><span>${e(k.name)}</span><b>${k.winners.map(w => e(who(w))).join(' &amp; ')}</b></div>`).join('')}</div>
    ${best(c).map(b => { const p = PHOTOS[c.id + '/' + b.uid]; return `<div class="rcp-b">${p ? `<img src="${e(p)}" alt="">` : ''}<div><b>Best in Show ${e(b.scale)}</b><br>${e([b.t.carName, who({num: b.t.carNumber, name: b.t.display || ''}).trim()].filter(Boolean).join(', '))}</div></div>`; }).join('')}
    ${fun.length ? `<p class="rcp-f">${fun.map(x => `<span>${x}</span>`).join(' \u00b7 ')}</p>` : ''}
    <div class="row"><a class="btn sm pri" href="#/c/${e(c.id)}/results">Full results</a> <button class="btn sm" data-a="share" data-k="c" data-id="${e(c.id)}">Share</button></div></div></div>`;
}
const slim = c => `<a class="card rcp-s" href="#/c/${G.esc(c.id)}/${recapReady(c) || Object.values(c.prizeFinal || {}).some(Boolean) ? 'results' : 'info'}"><span class="grow"><b>${G.esc(c.name)}</b>${draft(c)}<span class="sub">${G.esc(G.dateStr(c) || '')}</span></span><span class="pill w">${recapReady(c) ? 'completed' : Object.values(c.prizeFinal || {}).some(Boolean) ? 'results being finalized' : 'completed'}</span></a>`;
const mini = c => { const d = eventDays(c).end, r = c.recap; return `<a class="card rcp-m" href="#/c/${G.esc(c.id)}/results">${d ? `<span class="rcp-d"><small>${MON[Number(d.slice(5, 7)) - 1]}</small>${Number(d.slice(8))}</span>` : ''}<span class="grow"><b>${G.esc(c.name)}</b><span class="sub">${plural(r.runs, 'run')} \u00b7 ${plural(r.drivers, 'driver')} \u00b7 ${r.classes.length} class${r.classes.length === 1 ? '' : 'es'}</span></span><span aria-hidden="true">\u2192</span></a>`; };
// How an event is listed: finished ones shrink to a row (their winners are under Latest results), except in the Past
// view, where they are full winners cards. Everything else keeps the page's own card.
export const doneOr = (card, when) => c => !isDone(c) ? card(c) : when === 'past' && recapReady(c) ? winnersCard(c) : slim(c);

// Latest results: the newest event in full, up to five more in one line each. '' until an event has finished.
export function latestHTML(contests, redraw) {
  const l = latestResults(contests); if (!l.length) return '';
  best(l[0]).forEach(b => { const k = l[0].id + '/' + b.uid; if (k in PHOTOS) return; PHOTOS[k] = '';
    G.db.get(`contests/${l[0].id}/ssEntries/${b.uid}`).then(x => { if (x?.photo) { PHOTOS[k] = x.photo; redraw(); } }).catch(() => {}); });
  return `<section class="latest" aria-label="Latest results"><h2>Latest results</h2>${winnersCard(l[0])}${l.slice(1).map(mini).join('')}</section>`;
}
