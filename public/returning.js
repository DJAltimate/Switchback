// Organizers' list of a competition's returning drivers (Competition page). Returning drivers can register early when an
// event sets "Returning drivers can register from". The server adds everyone who checked in at an earlier event before
// each early window; organizers add drivers from before the app by email, or remove anyone.
import {returningId} from './early.js';
let G = {};
const L = {}, SUB = {}, OPEN = {};   // compId -> list; watch; card expanded
const esc = s => G.esc(s);
export function initReturning(g) { G = g;   // {db, esc, toast, user}
  document.addEventListener('click', e => { const t = e.target.closest?.('[data-rt]'); if (t) click(t).catch(x => G.toast('Could not save: ' + (x.message || x))); });
}
export function returningCard(c, unsubs) {
  if (!SUB[c.id]) { SUB[c.id] = G.db().watchWhere('returning', 'compId', c.id, l => { L[c.id] = (l || []).sort((a, b) => String(a.email).localeCompare(String(b.email))); draw(c.id); }); unsubs.push(() => { SUB[c.id]?.(); delete SUB[c.id]; }); }
  return `<div class="card" id="retcard">${body(c.id)}</div>`;
}
function draw(compId) { const el = document.getElementById('retcard'); if (el) el.innerHTML = body(compId); }
function body(compId) {
  const l = L[compId], n = l?.length || 0;
  return `<h3>Returning drivers</h3><p class="sub">They can register early when an event sets \u201cReturning drivers can register from\u201d in Setup. Everyone who checked in at an earlier event is added automatically before each early window. Add drivers from before the app by the email they sign in with.</p>
    <div class="row"><input type="email" id="rt_email" class="grow" placeholder="driver@example.com" aria-label="Email of a returning driver"><input type="text" id="rt_name" placeholder="Name (optional)" aria-label="Name"><button class="btn sm" data-rt="add" data-c="${esc(compId)}">Add</button></div>
    ${l ? `<p class="sub">${n} returning driver${n === 1 ? '' : 's'}. <button class="linkbtn" data-rt="toggle" data-c="${esc(compId)}">${OPEN[compId] ? 'Hide list' : 'Show list'}</button></p>` : '<p class="muted">Loading\u2026</p>'}
    ${l && OPEN[compId] ? `<div class="retlist">${l.map(d => `<div class="row" style="justify-content:space-between"><span>${esc(d.name || d.email)}${d.name ? ` <span class="sub">${esc(d.email)}</span>` : ''} <span class="pill${d.source === 'organizer' ? ' w' : ''}">${d.source === 'organizer' ? 'added by hand' : 'checked in before'}</span></span><button class="rm" data-rt="del" data-id="${esc(d.id)}" data-c="${esc(compId)}">remove</button></div>`).join('')}</div>` : ''}`;
}
async function click(t) {
  const c = t.dataset.c;
  if (t.dataset.rt === 'toggle') { OPEN[c] = !OPEN[c]; return draw(c); }
  if (t.dataset.rt === 'add') {
    const email = String(document.getElementById('rt_email')?.value || '').trim().toLowerCase(), name = String(document.getElementById('rt_name')?.value || '').trim().slice(0, 80);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return G.toast('Type the driver\u2019s email address.');
    await G.db().set('returning/' + returningId(c, email), {compId: c, email, name, source: 'organizer', at: Date.now()}, false); G.toast(`${name || email} can register early.`);
  }
  if (t.dataset.rt === 'del') { await G.db().del('returning/' + t.dataset.id); G.toast('Removed.'); }
}
