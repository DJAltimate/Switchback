// Linking past walk-in runs to an account (logic: lib/walklink.js). In My garage a driver finds their walk-in results and
// asks for them; on the competition page an organizer approves, says no, or undoes it.
import {findWalkins, linkOps, linkId} from './lib/walklink.js';
import {eventStart} from './lib/regwindow.js';
let G = {}, ME = null, ORG = {}, busy = false;   // ME = {uid, links, found, name}; ORG[compId] = {links, names}
const esc = s => G.esc(s), $ = s => document.querySelector(s);
const nth = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
const day = d => (d ? new Date(d + 'T12:00:00').toLocaleDateString([], {month: 'short', day: 'numeric', year: 'numeric'}) : '');
const eventOf = cid => G.contests().find(c => c.id === cid);
export function initWalkLinks(deps) { G = deps;
  document.addEventListener('click', e => { const t = e.target.closest?.('button[data-wl]'); if (t && !busy) { busy = true; t.disabled = true; click(t).catch(x => G.toast('Could not save: ' + (x.message || x))).finally(() => { busy = false; if (t.isConnected) t.disabled = false; }); } });
}

// ---- My garage ----
export const myLinks = uid => G.db().listWhere('walklinks', 'uid', uid).catch(() => []);
export async function renderWalkAsk(el, uid, name, kids) {
  ME = {uid, name, kids: kids || [], links: await myLinks(uid), found: null, open: false}; if (el.isConnected) drawMine();
}
function drawMine() {
  const el = $('#walkask'); if (!el || !ME) return; const l = ME.links.filter(x => x.status !== 'linked');
  el.innerHTML = `${l.map(x => `<div class="note">${x.status === 'asked' ? `Asked to add your walk-in runs from <b>${esc(eventOf(x.cid)?.name || 'an event')}</b>. An organizer will check it.` : `An organizer couldn\u2019t match your walk-in runs from <b>${esc(eventOf(x.cid)?.name || 'an event')}</b>. Ask them at the next event if that\u2019s wrong.`} <button class="linkbtn" data-wl="drop" data-id="${esc(x.id)}">${x.status === 'asked' ? 'Cancel' : 'OK'}</button></div>`).join('')}
    ${!ME.open ? '<p><button class="btn" data-wl="open">Raced as a walk-in before?</button></p>' : `<div class="card"><h3>Add your walk-in runs</h3><p class="sub">If you were signed up at the counter before you had an account, find those runs here. An organizer checks each one, and sees your name and email.</p>
      <label class="f" for="wl_name">Name you raced under</label><input type="text" id="wl_name" maxlength="80" value="${esc(ME.name)}"><div class="row" style="margin-top:8px"><button class="btn pri" data-wl="find">Find my runs</button><button class="btn" data-wl="shut">Close</button></div>
      ${ME.found ? ME.found.map((f, i) => `<div class="row seasonrow"><div class="grow"><b>${esc(f.event)}</b> <span class="sub">${esc(day(f.date))}</span>${f.rows.map(r => `<div class="sub">${esc(r.name)}: ${esc(r.cls)}, ${nth(r.place)} of ${r.of}</div>`).join('')}</div>${ME.links.some(x => x.id === linkId(f.cid, f.walkId, ME.uid)) ? '<span class="pill">asked</span>' : `<button class="btn sm" data-wl="ask" data-i="${i}">That\u2019s me</button>`}</div>`).join('') || '<p class="muted">No walk-in runs under that name yet. They show up once a class\u2019s results are final. Try just your first name.</p>' : ''}</div>`}`;
}
async function find() {
  ME.name = $('#wl_name').value.trim(); if (!ME.name) return G.toast('Type the name you raced under.');
  const evs = await Promise.all(G.contests().filter(c => c.compId && c.published !== false && Object.values(c.prizeFinal || {}).some(Boolean)).map(async c => ({contest: c, date: String(eventStart(c) || ''), results: await G.db().list(`contests/${c.id}/results`).catch(() => [])})));
  ME.found = findWalkins(evs, ME.name); drawMine();
}
async function ask(f) {
  const u = G.user(), id = linkId(f.cid, f.walkId, u.uid), d = {cid: f.cid, compId: f.compId, walkId: f.walkId, uid: u.uid, name: ME.name.slice(0, 80), email: String(u.email || '').toLowerCase(), kids: ME.kids.slice(0, 12), at: Date.now(), status: 'asked'};
  try { await G.db().batch([{path: 'walklinks/' + id, set: d}], true); } catch (x) { return G.toast(x.code === 'permission-denied' ? 'Those runs can\u2019t be asked for from this account. Ask an organizer about them.' : 'Could not send: ' + (x.message || x)); }
  ME.links.push({id, ...d}); drawMine(); G.toast('Sent. An organizer will check it.');
}

// ---- organizers ----
export function watchAsks(compId, redraw) {
  return G.db().watchWhere('walklinks', 'compId', compId, async l => {
    const O = ORG[compId] = {links: l || [], names: ORG[compId]?.names || {}}; redraw();
    for (const x of O.links.filter(x => !(x.id in O.names))) { O.names[x.id] = ''; const e = await G.db().get(`contests/${x.cid}/entries/${x.walkId}`).catch(() => null); O.names[x.id] = e?.name || ''; if (ORG[compId] === O) redraw(); }
  });
}
export function askNote(c) {
  const n = (ORG[c?.compId]?.links || []).filter(x => x.status === 'asked').length;
  return n ? `<div class="note">${n === 1 ? 'A driver asked' : `${n} drivers asked`} to add past walk-in runs to their account. <a href="#/k/${esc(c.compId)}">Check on the competition page</a></div>` : '';
}
export function walkLinksCard(c) {
  const O = ORG[c.id], l = O?.links || []; if (!l.length) return '';
  const line = x => `<b>${esc(eventOf(x.cid)?.name || 'Event')}</b><div class="sub">Walk-in name: <b>${esc(O.names[x.id] || '\u2026')}</b></div><div class="sub">Asked by: <b>${esc(x.name)}</b>, ${esc(x.email)}</div>`;
  const asked = l.filter(x => x.status === 'asked').sort((a, b) => a.at - b.at), linked = l.filter(x => x.status === 'linked').sort((a, b) => b.decidedAt - a.decidedAt);
  return `<div class="card" id="walklinks"><h3>Walk-in runs</h3>${asked.length ? `<p class="sub">These drivers raced as walk-ins and have an account now. Approving moves those runs, their results and season points to the account.</p>
    ${asked.map(x => `<div class="row seasonrow wrap"><div class="grow">${line(x)}</div><button class="btn pri sm" data-wl="yes" data-c="${esc(c.id)}" data-id="${esc(x.id)}">Approve</button><button class="btn sm" data-wl="no" data-c="${esc(c.id)}" data-id="${esc(x.id)}">Not them</button></div>`).join('')}` : '<p class="muted">Nobody is waiting.</p>'}
    ${linked.length ? `<details><summary>Linked (${linked.length})</summary>${linked.map(x => `<div class="row seasonrow"><div class="grow">${line(x)}</div><button class="btn sm" data-wl="undo" data-c="${esc(c.id)}" data-id="${esc(x.id)}">Undo</button></div>`).join('')}</details>` : ''}</div>`;
}
async function decide(x, undo) {
  const db = G.db(), p = `contests/${x.cid}/`;
  const [contest, runs, scores, saved, prizes, numbers] = await Promise.all([db.fresh('contests/' + x.cid), ...['runs', 'scores', 'results', 'prizes'].map(k => db.listFresh(p + k)), db.listWhere('numbers', 'compId', x.compId, true)]);
  if (!contest) return G.toast('That event is gone.');
  const r = linkOps({link: x, contest, runs, scores, saved, prizes, numbers, undo});
  if (!undo && !r.ops.length) return G.toast('No runs left to move for that walk-in.');
  await db.batch([...r.ops, {path: 'walklinks/' + x.id, update: {status: undo ? 'asked' : 'linked', by: G.user()?.email || '', decidedAt: Date.now(), moved: r.moved}}], true);
  G.toast(undo ? 'Undone. The runs belong to the walk-in again.' : `${x.name}\u2019s walk-in runs are on their account now.`);
}
async function click(t) {
  const a = t.dataset.wl;
  if (a === 'open' || a === 'shut') { ME.open = a === 'open'; ME.found = null; return drawMine(); }
  if (a === 'find') return find();
  if (a === 'ask') return ask(ME.found[Number(t.dataset.i)]);
  if (a === 'drop') { await G.db().del('walklinks/' + t.dataset.id); ME.links = ME.links.filter(x => x.id !== t.dataset.id); return drawMine(); }
  const x = ORG[t.dataset.c]?.links.find(y => y.id === t.dataset.id); if (!x) return;
  if (a === 'yes') return decide(x, false);
  if (a === 'undo') return decide(x, true);
  if (a === 'no') { await G.db().set('walklinks/' + x.id, {status: 'declined', by: G.user()?.email || '', decidedAt: Date.now()}); G.toast('Marked as not them.'); }
}
