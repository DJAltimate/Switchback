// Info tab, with the course maps from the Crawlagon builder.
// Moved out of app.js unchanged; app.js passes in what it owns through G (live getters).
import {paint} from './lib/paint.js';
import {ckCodeHTML, myCard} from './qrcheckin.js';
import {regState, regLine} from './lib/regwindow.js';
import {regFor} from './early.js';
import {sponsorStrip} from './sponsors.js';
import {prizeInfoHTML} from './prizes.js';
import {bisWinnersHTML} from './showshine.js';
import {perksDriverHTML} from './raffle.js';
import {linksPath, linksFrom, linksOpen} from './lib/courselinks.js';
import {timesLine} from './lib/runalerts.js';
import {fmtWhen, tzOf} from './lib/regwindow.js';
let G = {};
export function initInfoTab(g) { G = g; }
// ---------- course maps (from the Crawlagon builder) ----------
// Gate markers exactly as placed in the builder (start, numbered, bonus) and the driving line, drawn from above.
function gateCountText(m) { const c = m.counts || {}, nums = Object.keys(c).filter(k => /^\d+$/.test(k)).sort((a, b) => a - b);
  return [c.start ? `${c.start} start` : '', nums.length ? `numbered ${nums.map(n => `${n}\u00d7${c[n]}`).join(', ')}` : '', c.finish ? `${c.finish} finish` : '', c.bonus ? `${c.bonus} bonus` : ''].filter(Boolean).join(' \u00b7 ') + ' markers'; }
function courseMapSVG(m) {
  if (!m?.bounds) return '';
  const [x0, y0, x1, y1] = m.bounds, pad = 60, w = x1 - x0 + 2 * pad, h = y1 - y0 + 2 * pad, r = Math.max(w, h) / 45;
  const col = {start: '#1f7a14', number: '#d9480f', bonus: '#1c7ed6', finish: '#111', other: '#888'};
  return `<svg class="cmap" viewBox="${x0 - pad} ${y0 - pad} ${w} ${h}" role="img" aria-label="Course map with gate markers">
    ${[m.line, ...(m.forks || []).map(f => f.pts)].filter(l => l?.length).map(l => `<polyline points="${l.join(' ')}" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="${r / 2.5}" stroke-dasharray="${r} ${r / 1.5}" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}
    ${(m.gates || []).map(g => `<g><circle cx="${g.x}" cy="${g.y}" r="${r}" fill="${col[g.kind] || '#888'}"/><text x="${g.x}" y="${g.y}" dy=".35em" text-anchor="middle" font-size="${r * 1.15}" font-weight="700" fill="#fff">${g.kind === 'number' ? G.esc(g.label) : g.kind === 'start' ? 'S' : g.kind === 'bonus' ? 'B' : g.kind === 'finish' ? 'F' : '?'}</text></g>`).join('')}
  </svg><div class="cmkey"><span style="--k:#1f7a14">Start</span><span style="--k:#d9480f">Numbered gate</span><span style="--k:#1c7ed6">Bonus</span>${m.counts?.finish ? '<span style="--k:#111">Finish</span>' : ''}<span class="sub">dashes: driving line</span></div>`;
}
function regBlock(c) {
  const r = regFor(c, G.now()); G.regTimer(c);
  if (r.open) return `<div class="row" style="align-items:center"><a class="btn pri" href="#/c/${G.ST.cid}/register">${G.ST.mine && !G.ST.mine.withdrawn ? 'My registration' : 'Register'}</a><span class="sub">${G.esc(regLine(r))}</span></div>`;
  return `<div class="row" style="align-items:center"><span class="pill w">${G.esc(regLine(r))}</span>${G.ST.mine && !G.ST.mine.withdrawn ? `<a class="btn sm" href="#/c/${G.ST.cid}/register">My registration</a>` : ''}</div>`;
}
// Discount codes are readable once this driver is checked in.
function perksWatch() {
  if (!G.ST.mine?.present || G.ST.perkW || G.STAFF()) return; G.ST.perkW = true;
  G.unsubs.push(G.db.watch(`contests/${G.ST.cid}/perks`, l => { G.ST.perks = l || []; if (G.ST.tab === 'info') { G.ST.drawn = null; G.draw('info'); } }));
}
// Links that open a course in 3D: organizers always have them (app.js watches them); everyone else asks once they're open,
// and a page left open gets them at that moment.
function linksWatch(c) {
  const st = G.ST, now = G.now(), from = linksFrom(c); clearTimeout(st.linkT);
  if (G.STAFF() || st.courseLinks || !from || !(c.courses || []).some(co => co.map)) return;
  const again = ms => { st.linkT = setTimeout(() => { if (G.ST === st && st.tab === 'info') { st.drawn = null; G.draw('info'); } }, ms); };
  if (now < from) { if (from - now < 864e5) again(from - now + 1500); return; }
  if (st.linkAsk) return; st.linkAsk = true;
  G.db.get(linksPath(st.cid)).then(x => { st.courseLinks = x?.links || {}; again(0); }, () => { st.linkAsk = false; if ((st.linkTries = (st.linkTries || 0) + 1) < 4) again(15000); });
}
function linkHTML(c, co) {
  const link = G.ST.courseLinks?.[co.id] || co.crawlagon, open = linksOpen(c, G.now()); if (!/^https:\/\//i.test(link || '') || !(open || G.STAFF())) return '';
  return `<p><a href="${G.esc(link)}" target="_blank" rel="noopener">Open in the Crawlagon builder (3D)</a>${open ? '' : `<br><span class="sub">Only organizers see this link${linksFrom(c) ? ` until ${G.esc(fmtWhen(linksFrom(c), tzOf(c)))}` : '. Add the contest days in Setup to open it to drivers'}.</span>`}</p>`;
}
const voteBanner = c => c.showShine?.on && c.vote?.state === 'open' ? `<div class="card good"><b>Best in Show voting is open!</b> <a class="btn pri" href="#/c/${G.esc(G.ST.cid)}/vote">Vote now</a></div>` : '';
function info() {
  const c = G.ST.c; perksWatch(); linksWatch(c);
  paint(G.$('#tabbody'), `${G.ST.mine && !G.ST.mine.present && G.user ? `<details class="card ckcode"><summary><b>My check-in code</b> <span class="sub">show it at the check-in table</span></summary>${ckCodeHTML(G.user.uid)}</details>` : ''}${voteBanner(c)}${myCard()}${G.ST.mine?.present ? perksDriverHTML(G.ST.perks) : ''}<div class="card"><div>${G.dateStr(c)}</div>${timesLine(c) ? `<div class="evtimes">${G.esc(timesLine(c))}</div>` : ''}<div class="sub">${G.esc(c.location)}</div><p class="rules">${G.esc(c.about)}</p>
   ${regBlock(c)}</div>
   ${c.theme === 'rumble' ? '<div class="mrrlogo"><img src="mrr/logo-full.jpg" alt="Mini Rock Rumble"></div>' : ''}${c.scoringSummary ? `<details class="card"><summary><b>How scoring works</b>${c.ruleset?.name ? ` <span class="sub">\u00b7 ${G.esc(c.ruleset.name)}${c.ruleset.version ? ' ' + G.esc(c.ruleset.version) : ''}</span>` : ''}</summary><div class="rules">${G.esc(c.scoringSummary)}</div>${c.ruleset?.source ? `<p class="sub"><a href="${G.esc(c.ruleset.source)}" target="_blank" rel="noopener">Official rules</a></p>` : ''}</details>` : ''}
   ${(c.courses || []).some(co => co.map) ? `<h2>Courses</h2>${(c.courses || []).filter(co => co.map).map(co => `<details class="card"><summary><b>${G.esc(co.name)}</b> <span class="sub">${G.esc(gateCountText(co.map))}</span></summary>${courseMapSVG(co.map)}${linkHTML(c, co)}</details>`).join('')}` : ''}
   ${c.generalRules ? `<h2>General rules</h2><div class="card rules">${G.esc(c.generalRules)}</div>` : ''}
   ${prizeInfoHTML()}${bisWinnersHTML()}${c.compId ? sponsorStrip(c.compId) : ''}
   <h2>Classes &amp; Class Rules</h2>${(c.classes || []).map(k => `<details class="card"><summary>${G.esc(k.name)} <span class="sub">· $${k.feeAdult} (18+) / $${k.feeYoung} (17 &amp; under)</span></summary><div class="rules">${G.esc(k.rules || 'No class rules posted.')}</div></details>`).join('') || '<p class="muted">Classes coming soon.</p>'}`);
}

export {gateCountText, courseMapSVG, info};
