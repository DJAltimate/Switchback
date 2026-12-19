// Schedule tab and the schedule table (judge assignments, drag to pin a judge).
// Moved out of app.js unchanged; app.js passes in what it owns through G (live getters).
import {paint} from './lib/paint.js';
import {pushCard, pushState} from './push.js';
import {sameFamily} from './lib/schedule.js';
let G = {};
export function initSchedTable(g) { G = g; }
// ---- the schedule table ----
function schedHTML(rows, staff) {
  const c = G.ST.c, cls = id => (c.classes.find(k => k.id === id) || {}).name || '', course = id => (c.courses.find(x => x.id === id) || {}).name || '';
  const t = G.now(), slots = G.TWO() ? 2 : 1, duty = staff ? G.onDutyJudges() : [], runOf = id => G.ST.runs.find(x => x.id === id) || {};
  const loads = staff ? (G.PLAN?.loads || {}) : {};
  const fc = G.ST.schedCourse || '', mineOnly = !staff && G.ST.schedMine && G.user;
  const list = rows.map((r, i) => ({r, n: i + 1})).filter(({r}) => (!fc || r.courseId === fc) && (!mineOnly || r.uid === G.user.uid));
  const when = r => r.state === 'running' ? '<b>Running</b>' : r.state === 'called' ? '<b>At the line</b>' : `${G.fmtClock(r.start)}<small>${r.start - t < 60e3 ? 'next' : `in ${Math.round((r.start - t) / 60e3)} min`}</small>`;
  const flag = (r) => [
    staff && r.flags.includes('tight') ? '<span class="pill w" title="Less time than the setting between this driver’s runs">close to their other run</span>' : '',
    staff && r.flags.includes('swap-in') ? '<span class="pill" title="The usual judge is family or busy, so someone sits in for this run">swap for this run</span>' : '',
    staff && r.flags.includes('no-judge') ? '<span class="pill w">no judge available</span>' : '',
    staff && r.flags.includes('judge-changed') ? '<span class="pill w" title="The judge you picked can’t do this run now">picked judge changed</span>' : ''].join('');
  const jcell = r => {
    if (!staff) return '';
    if (r.state !== 'waiting') return `<div class="sj">${(r.judges || []).map(u => u ? G.esc(G.judgeLabel(u)) : '<span class="muted">none</span>').join('<br>')}</div>`;
    const run = runOf(r.id), pins = run.judgesPinned ? (run.judges || []) : [], who = G.personName(r.uid);
    return `<div class="sj">${Array.from({length: slots}, (_, s) => { const auto = r.judges?.[s];
      return `<span class="sjslot" data-r="${r.id}" data-s="${s}">${slots > 1 ? `<small>${s ? '2nd' : 'Lead'}</small>` : ''}<select data-a="sjudge" data-r="${r.id}" data-s="${s}" aria-label="Judge for ${G.esc(r.display)}">
        <option value="">${pins[s] ? 'Auto' : 'Auto: ' + G.esc(auto ? G.judgeLabel(auto) : 'none')}</option>
        ${duty.map(u => { const fam = u === r.uid || sameFamily(G.personName(u), who); return `<option value="${u}" ${pins[s] === u ? 'selected' : ''} ${fam ? 'disabled' : ''}>${G.esc(G.shortName(G.personName(u)))}${fam ? ' (family)' : ` · ${loads[u] || 0}`}</option>`; }).join('')}
      </select>${r.swap?.[s] ? '<span class="pill" title="Not the judge in this seat right now; they’ll be asked to swap in">swap in</span>' : ''}</span>`; }).join('')}</div>`;
  };
  const body = list.map(({r, n}) => `<div class="srow ${G.user && r.uid === G.user.uid ? 'mine' : ''} st-${r.state}" data-r="${r.id}" data-st="${r.state}">
    ${staff ? (r.state === 'waiting' ? `<span class="sh" data-drag="${r.id}" title="Drag to move" aria-hidden="true">⠇</span>` : '<span></span>') : ''}
    <span class="sn">${n}</span><span class="stime">${when(r)}</span>
    <span class="sname"><b>${G.esc(G.dn(r))}</b><small>${G.esc(cls(r.classId))} · ${G.esc(course(r.courseId))}</small>${flag(r)}</span>
    ${jcell(r)}
    ${staff ? (r.state === 'waiting' ? `<span class="smv"><button class="btn sm" data-a="smove" data-r="${r.id}" data-d="-1" aria-label="Move up">▲</button><button class="btn sm" data-a="smove" data-r="${r.id}" data-d="1" aria-label="Move down">▼</button></span>` : '<span></span>') : ''}
  </div>`).join('');
  const filters = `<div class="row schedf"><span class="sub">Course</span><button class="chip ${fc ? '' : 'on'}" data-a="schedc" data-v="">All</button>${(c.courses || []).map(co => `<button class="chip ${fc === co.id ? 'on' : ''}" data-a="schedc" data-v="${co.id}">${G.esc(co.name)}</button>`).join('')}
    ${!staff && G.user && rows.some(r => r.uid === G.user.uid) ? `<button class="chip ${G.ST.schedMine ? 'on' : ''}" data-a="schedmine">Only my runs</button>` : ''}</div>`;
  const empty = G.ST.runs.length && G.ST.runs.every(r => r.state === 'done' || r.state === 'noshow') ? `All runs are finished. <a href="#/c/${G.ST.cid}/results">See the results</a>.` : 'No runs on the schedule yet. Runs appear once the driver is checked in, teched and paid.';
  return filters + `<div class="sched ${staff ? 'staff' : ''} slots${slots}">${body || `<div class="muted" style="padding:12px">${empty}</div>`}</div>`;
}
function notReady() {
  const free = G.freeRunIds(), cls = id => (G.ST.c.classes.find(k => k.id === id) || {}).name || '';
  const list = G.runsNow().filter(r => r.state === 'waiting').map(r => ({r, miss: G.checkStatus(r, free)})).filter(x => x.miss.length);
  if (!list.length) return '';
  return `<details class="card"><summary><b>${list.length} run${list.length > 1 ? 's' : ''} not on the schedule yet</b> <span class="sub">\u00b7 they join when the driver is marked present, teched and paid on Check-in</span></summary>
    ${list.map(({r, miss}) => `<div class="deck row"><div class="grow"><b>${G.esc(r.display)}</b> <span class="sub">${G.esc(cls(r.classId))}</span></div>${miss.map(m => `<span class="pill w">${m}</span>`).join('')}</div>`).join('')}</details>`;
}
function dutyPalette() {
  const duty = G.onDutyJudges(), off = (G.ST.unlocked || []).filter(j => j.off), loads = G.PLAN?.loads || {};
  return `<div class="card"><b>Judges on duty</b> <span class="sub">· runs scored or scheduled. Drag a judge onto a run, or pick from its list.</span>
   <div class="row jpal">${duty.map(u => `<span class="jchip" draggable="true" data-u="${u}">${G.esc(G.shortName(G.personName(u)))} <b>${loads[u] || 0}</b><button class="rm" data-a="joff" data-u="${u}" title="Off duty">✕</button></span>`).join('') || '<span class="muted">No judges yet. Judges unlock the Judge tab with the PIN.</span>'}</div>
   ${off.length ? `<div class="row"><span class="sub">Off duty:</span>${off.map(j => `<button class="chip" data-a="jon" data-u="${j.id}">+ ${G.esc(G.shortName(j.name || j.email || 'Judge'))}</button>`).join('')}</div>` : ''}</div>`;
}
function scheduleTab() {
  const rows = G.schedRows(), mine = G.user ? rows.filter(r => r.uid === G.user.uid) : [];
  paint(G.$('#tabbody'), (mine.length || G.user ? pushCard() : '') + `<p class="sub">Times are estimates and update as the day goes on. Order can change (walk-ins, breaks, schedule fixes).</p>` + schedHTML(rows, false));
  if (mine.length || G.user) pushState();
}
// Move a run in its course's line and save the new order. Its judges come along with it when they can.
async function reorderCourse(list, movedId) {
  const runs = list.map(x => G.ST.runs.find(r => r.id === x.id)).filter(Boolean), seqs = runs.map(r => Number(r.seq) || 0).sort((a, b) => a - b);
  for (let i = 1; i < seqs.length; i++) if (seqs[i] <= seqs[i - 1]) seqs[i] = seqs[i - 1] + 1;
  const row = G.schedRows().find(x => x.id === movedId), moved = G.ST.runs.find(r => r.id === movedId);
  await Promise.all(runs.map((r, i) => {
    const d = r.seq !== seqs[i] ? {seq: seqs[i]} : {};
    if (r.id === movedId) { d.pinOrder = true; if (!moved.judgesPinned && row?.judges?.some(Boolean)) { d.judges = row.judges; d.judgesPinned = true; } }
    return Object.keys(d).length ? G.db.set(`contests/${G.ST.cid}/runs/${r.id}`, d) : null;
  }));
  G.ST.drawn = null; G.draw(G.ST.tab);
}
function moveRun(id, targetId, after) {
  const rows = G.schedRows(), r = rows.find(x => x.id === id), tg = rows.find(x => x.id === targetId); if (!r || !tg || r.id === tg.id) return;
  const L = rows.filter(x => x.courseId === r.courseId && x.state === 'waiting' && x.id !== id);
  let i = tg.courseId === r.courseId ? L.findIndex(x => x.id === tg.id) + (after ? 1 : 0) : L.findIndex(x => after ? x.start > tg.start : x.start >= tg.start);
  if (i < 0) i = L.length; L.splice(i, 0, r);
  return reorderCourse(L, id);
}
function nudgeRun(id, d) {
  const rows = G.schedRows(), r = rows.find(x => x.id === id); if (!r) return;
  const L = rows.filter(x => x.courseId === r.courseId && x.state === 'waiting'), i = L.indexOf(r), j = i + d;
  if (j < 0 || j >= L.length) return;
  [L[i], L[j]] = [L[j], L[i]]; return reorderCourse(L, id);
}
async function pinJudge(rid, s, uid) {
  const run = G.ST.runs.find(x => x.id === rid); if (!run) return;
  if (uid) { const who = G.personName(run.uid); if (uid === run.uid || sameFamily(G.personName(uid), who)) return G.toast(`${G.shortName(G.personName(uid))} can’t judge ${run.display}: same family.`); }
  const arr = Array.from({length: G.TWO() ? 2 : 1}, (_, k) => (run.judgesPinned ? (run.judges || [])[k] : null) || null);
  arr[s] = uid || null;
  if (uid && arr.filter(x => x === uid).length > 1) arr[1 - s] = null;   // one judge can't hold both seats
  await G.db.set(`contests/${G.ST.cid}/runs/${rid}`, {judges: arr, judgesPinned: arr.some(Boolean)});
}
// Drag a run by its handle (works with a finger or a mouse).
document.addEventListener('pointerdown', e => {
  const h = e.target.closest?.('[data-drag]'); if (!h || !G.CAN('order')) return;
  e.preventDefault(); const id = h.dataset.drag, row = h.closest('.srow'); G.ST.dragging = true; row.classList.add('dragging');
  let target = null, after = false;
  const clear = () => document.querySelectorAll('.srow.dropb,.srow.dropa').forEach(x => x.classList.remove('dropb', 'dropa'));
  const move = ev => {
    clear(); const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.srow[data-r]');
    if (el && el !== row && el.dataset.st === 'waiting') { const b = el.getBoundingClientRect(); after = ev.clientY > b.top + b.height / 2; el.classList.add(after ? 'dropa' : 'dropb'); target = el.dataset.r; } else target = null;
    if (ev.clientY < 70) scrollBy(0, -14); else if (ev.clientY > innerHeight - 70) scrollBy(0, 14);
  };
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); clear(); row.classList.remove('dragging'); G.ST.dragging = false;
    if (target) moveRun(id, target, after); else G.draw(G.ST.tab); };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
// Drag a judge chip onto a run's judge box (mouse; on phones use the list in the box).
document.addEventListener('dragstart', e => { const c = e.target.closest?.('.jchip'); if (c) { e.dataTransfer.setData('text/plain', c.dataset.u); e.dataTransfer.effectAllowed = 'copy'; } });
document.addEventListener('dragover', e => { const s = e.target.closest?.('.sjslot'); if (s) { e.preventDefault(); s.classList.add('over'); } });
document.addEventListener('dragleave', e => { e.target.closest?.('.sjslot')?.classList.remove('over'); });
document.addEventListener('drop', e => { const s = e.target.closest?.('.sjslot'); if (!s) return; e.preventDefault(); s.classList.remove('over'); const u = e.dataTransfer.getData('text/plain'); if (u) pinJudge(s.dataset.r, Number(s.dataset.s), u); });

export {schedHTML, notReady, dutyPalette, scheduleTab, nudgeRun, pinJudge};
