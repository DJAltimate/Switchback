// Scores tab: organizers fix or enter a score.
// Moved out of app.js unchanged; app.js passes in what it owns through G (live getters).
import {fmtTime} from './lib/scoring.js';
import {paint} from './lib/paint.js';
import {gateEditHTML, isGateButton} from './gates.js';
import {historyHTML, disputesHTML} from './scorehist.js';
let G = {};
export function initScoreEdit(g) { G = g; }
// Marking a class final hands out its prizes, so the button stays on Prizes; this gets people there from the scores.
const finalLink = (c, k, rows) => c.prizeFinal?.[k.id] ? ' <span class="pill">Results final</span>'
  : G.canFinal && rows.some(r => r.status === 'final') ? ` <a class="btn sm" href="#/c/${G.esc(G.ST.cid)}/prizes" data-gofinal="${G.esc(k.id)}">Mark final \u2192</a>` : '';
document.addEventListener('click', e => {
  const k = e.target.closest?.('[data-gofinal]')?.dataset.gofinal; if (!k) return;
  let n = 0; const find = () => { const el = document.getElementById('pzclass_' + k); if (el) el.scrollIntoView({block: 'center'}); else if (n++ < 20) setTimeout(find, 100); };
  setTimeout(find, 50);
});
// ---------- admin score editing ----------
function scoresTab() {
  const c = G.ST.c, body = G.$('#tabbody'), runs = G.queueNow().runs, scoreOf = id => G.ST.scores.find(s => s.id === id);
  if (G.ST.editing) {
    const e = G.ST.editing, run = runs.find(r => r.id === e.runId) || {}, old = scoreOf(e.runId) || {counts: {}};
    body.innerHTML = `<div class="card"><h3>${G.esc(run.display || old.display)}</h3><div class="sub">${G.esc((c.classes.find(k => k.id === (run.classId || old.classId)) || {}).name || '')}</div>
    ${old.gates ? gateEditHTML(old.gates) : ''}${(c.scoreButtons || []).map(b => `<div class="row" style="justify-content:space-between;margin-top:8px"><span>${G.esc(b.label)} <span class="sub">(${b.pts} each)</span></span><input type="number" min="0" id="ec_${b.id}" ${old.gates && isGateButton(c.scoreButtons, b) ? 'readonly' : ''} style="width:90px" value="${old.counts?.[b.id] || 0}"></div>`).join('')}
    <label class="f">Time (seconds, decimals ok)</label><input type="number" step="0.1" id="et" value="${old.timeMs != null ? (old.timeMs / 1000).toFixed(1) : ''}">
    <label class="f"><input type="checkbox" id="eto" ${old.timedOut ? 'checked' : ''}> Did not finish in time (${G.toLabel(c)})</label>
    <label class="f"><input type="checkbox" id="epo" ${old.pointOut ? 'checked' : ''}> Point out (run was stopped at the point limit)</label>
    ${old.status === 'final' ? '<label class="f">Why is this score being changed? <span class="req">*</span></label><input id="ereason" maxlength="300" placeholder="e.g. Judges reviewed video: one gate penalty too many">' : ''}
    <p><button class="btn pri" data-a="savescore">Save score</button> <button class="btn" data-a="cancelscore">Cancel</button> ${scoreOf(e.runId) ? '<button class="btn warn" data-a="delscore">Delete score and re-queue</button>' : ''}</p>
    <div id="sigshow"></div>
    ${old.twoJudge ? `<div class="note">Scored by two judges${old.disagreed ? ', who disagreed at first and reconciled' : ', who agreed'}.${(old.judges || []).map(j => `<div class="sub">${G.esc(j.seat === 'lead' ? 'Lead' : 'Second')} (${G.esc(j.name)}) at finish: ${(c.scoreButtons || []).map(b => `${G.esc(b.label)} ${j.atFinish?.[b.id] || 0}`).join(', ')}</div>`).join('')}</div>` : ''}
    ${(old.history || []).length ? `<div class="sub">Edited ${old.history.length} time(s). Earlier totals: ${old.history.map(h => h.total).join(', ')}</div>` : ''}
    <h3>Change history</h3>${historyHTML(e.runId)}
    <h3>Log a dispute</h3><p class="sub">Record a driver's or judge's challenge to this score. It stays in the list until resolved.</p>
    <textarea id="dtext" rows="2" maxlength="500" placeholder="What is being disputed, and by whom"></textarea><p><button class="btn sm" data-a="dlog" data-r="${e.runId}">Log dispute</button></p></div>`; return;
  }
  const missing = runs.filter(r => r.state === 'done' && !scoreOf(r.id));
  paint(body, disputesHTML() + (missing.length ? `<h2>Finished without a score</h2>${missing.map(r => `<div class="card row"><div class="grow">${G.esc(r.display)}</div><button class="btn sm" data-a="editscore" data-r="${r.id}">Enter score</button></div>`).join('')}` : '')
  + (c.classes || []).map(k => { const rows = G.ST.scores.filter(s => s.classId === k.id).sort((a, b) => a.total - b.total);
    return `<div class="sec seclink"><b>${G.esc(k.name)}</b>${finalLink(c, k, rows)}</div><div class="card">${rows.map(r => `<div class="deck row"><div class="grow">${G.esc(r.display)} ${r.status === 'live' ? '<span class="pill w">in progress</span>' : ''}${r.edited ? '<span class="pill w">edited</span>' : ''}${r.status === 'final' ? (r.signed ? '<span class="pill">signed</span>' : r.signed === false ? '<span class="pill w">unsigned</span>' : '') : ''}${r.twoJudge ? `<span class="pill">2 judges</span>${r.disagreed ? '<span class="pill w">reconciled</span>' : ''}` : ''}</div><b>${r.total}</b><span class="sub" style="width:60px;text-align:right">${fmtTime(r.timeMs)}</span><button class="btn sm" data-a="editscore" data-r="${r.id}">Edit</button></div>`).join('') || '<div class="muted">No scores yet</div>'}</div>`; }).join(''));
}
export {scoresTab};
