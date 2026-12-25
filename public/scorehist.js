// Score change history: the audit trail, disputes and saving an edited score.
// Moved out of app.js unchanged; app.js passes in what it owns through G (live getters).
import {publicName, staffName} from './contacts.js';
import {prizesFollow} from './prizes.js';
import {calcTotal, fmtTime, runMarks} from './lib/scoring.js';
let G = {};
export function initScoreHist(g) { G = g; }
// ---------- score change history ----------
// Every score that is finalized, entered, edited, voided or deleted leaves a permanent entry: who, when, before, after and why.
const scoreSnap = s => s ? {total: s.total ?? null, timeMs: s.timeMs ?? null, counts: s.counts || {}, timedOut: !!s.timedOut, pointOut: !!s.pointOut, status: s.status || ''} : null;
function audit(runId, action, before, after, reason = '') {
  const run = G.ST.runs.find(r => r.id === runId) || {};
  return G.db.set(`contests/${G.ST.cid}/audit/${runId}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, {runId, display: run.display || after?.display || before?.display || '', classId: run.classId || after?.classId || before?.classId || '',
    action, before: scoreSnap(before), after: scoreSnap(after), reason: String(reason || '').slice(0, 300), by: G.user?.uid || '', byName: staffName(), at: Date.now()}, false).catch(() => {});
}
const AUDIT_WORD = {final: 'Scored', entered: 'Entered by hand', edit: 'Edited', delete: 'Deleted and re-queued', void: 'Run voided', dispute: 'Dispute logged', resolved: 'Dispute resolved'};
function historyHTML(runId) {
  const list = (G.ST.audit || []).filter(x => x.runId === runId); if (!list.length) return '<p class="sub">No changes recorded yet.</p>';
  const v = s => s ? `${s.total ?? '\u2013'} pts${s.timeMs != null ? ' \u00b7 ' + fmtTime(s.timeMs) : ''}${s.timedOut ? ' \u00b7 timed out' : ''}${G.pauseTxt(s) ? ' \u00b7 ' + G.pauseTxt(s) : ''}` : '\u2013';
  return `<div class="hist">${list.map(x => `<div class="hrow"><b>${G.esc(AUDIT_WORD[x.action] || x.action)}</b> <span class="sub">${new Date(x.at).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})} \u00b7 ${G.esc(x.byName || 'someone')}</span>
    ${x.before || x.after ? `<div class="sub">${x.before ? G.esc(v(x.before)) + ' \u2192 ' : ''}${x.after ? G.esc(v(x.after)) : 'removed'}</div>` : ''}${x.reason ? `<div>\u201c${G.esc(x.reason)}\u201d</div>` : ''}</div>`).join('')}</div>`;
}
function disputesHTML() {
  const open = (G.ST.disputes || []).filter(d => d.status === 'open'); if (!open.length) return '';
  return `<h2>Open disputes</h2>${open.map(d => `<div class="card"><b>${G.esc(d.display)}</b> <span class="sub">${G.esc((G.ST.c.classes.find(k => k.id === d.classId) || {}).name || '')} \u00b7 logged by ${G.esc(d.byName)} ${new Date(d.at).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})}</span><div>${G.esc(d.text)}</div>
    <div class="row"><input id="res_${d.id}" placeholder="How it was resolved" style="flex:1"><button class="btn sm pri" data-a="dresolve" data-id="${d.id}">Resolve</button><button class="btn sm" data-a="editscore" data-r="${d.runId}">Open score</button></div></div>`).join('')}`;
}
async function saveScore() {
  const c = G.ST.c, e = G.ST.editing, runs = G.queueNow().runs, run = runs.find(r => r.id === e.runId) || {}, old = G.ST.scores.find(s => s.id === e.runId);
  const counts = {}; (c.scoreButtons || []).forEach(b => { counts[b.id] = Math.min(999, Math.max(0, Math.round(Number(G.$('#ec_' + b.id).value) || 0))); });
  const timedOut = G.$('#eto').checked, secs = G.$('#et').value, t = calcTotal({...G.rulesOf(), buttons: c.scoreButtons || [], counts: counts, timedOut: timedOut, pointOut: G.$('#epo').checked});
  if (secs !== '' && !(Number(secs) >= 0 && Number(secs) <= 36000)) { G.$('#et').focus(); return G.toast('Check the time: it\u2019s in seconds, from 0 up.'); }
  const reason = (G.$('#ereason')?.value || '').trim();
  if (old?.status === 'final' && !reason) { G.$('#ereason')?.focus(); return G.toast('Please say why the score is being changed.'); }
  const hist = old ? [...(old.history || []), {total: old.total, timeMs: old.timeMs, counts: old.counts, timedOut: old.timedOut, at: Date.now(), by: publicName()}] : [];
  await G.db.set(`contests/${G.ST.cid}/scores/${e.runId}`, {runId: e.runId, classId: run.classId || old?.classId, courseId: run.courseId || old?.courseId, display: run.display || old?.display, counts, ...(G.$('#egates') ? {gates: G.$('#egates').dataset.g} : {}), marks: runMarks(counts, old?.marks), base: t.base, penalty: t.penalty, total: t.total, timedOut, pointOut: G.$('#epo').checked, timeMs: secs === '' ? null : Math.round(Number(secs) * 1000), status: 'final', edited: !!old, editedBy: publicName(), editedAt: Date.now(), history: hist, ts: old?.ts || Date.now()}, true);
  if (run.state !== 'done') await G.db.set(`contests/${G.ST.cid}/runs/${e.runId}`, {state: 'done', finishedAt: Date.now()});
  audit(e.runId, old?.status === 'final' ? 'edit' : 'entered', old?.status === 'final' ? old : null, {total: t.total, timeMs: secs === '' ? null : Math.round(Number(secs) * 1000), counts, timedOut, pointOut: G.$('#epo').checked, status: 'final', display: run.display || old?.display, classId: run.classId || old?.classId}, reason);
  G.ST.editing = null; G.scoresTab();
  prizesFollow([run.classId || old?.classId]);
}

export {audit, historyHTML, disputesHTML, saveScore};
