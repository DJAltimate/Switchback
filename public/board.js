// Results: the leaderboard, podium, text/CSV export and a driver's shareable result.
// Moved out of app.js unchanged; app.js passes in what it owns (live contest data, the signed-in person, helpers).
import {rankClass, fmtTime} from './lib/scoring.js';
import {prizeLine} from './prizes.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let G = {ST: () => ({}), user: () => null};
export function initBoard(g) { G = {...G, ...g}; }
// ---------- export results ----------
function exportRows() {
  const full = rid => { const r = G.ST().runs.find(x => x.id === rid), e = r && G.ST().entries.find(x => x.id === r.uid); return G.CAN('contacts') && e && (r.kid == null || r.kid === '') && e.adult ? e.name : ''; };
  return (G.ST().c.classes || []).flatMap(k => rankClass(G.ST().scores.filter(s => s.classId === k.id)).map(r => ({cls: k.name, rank: r.rank, name: r.display, full: full(r.runId || r.id), pts: r.total, time: fmtTime(r.timeMs), out: r.pointOut ? 'yes' : '', timeout: r.timedOut ? 'yes' : ''})));
}
function exportCSV() {
  const q = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  const rows = exportRows(), adm = G.CAN('contacts');
  const head = ['Class', 'Place', 'Driver', ...(adm ? ['Full name (registrant)'] : []), 'Points', 'Time', 'Point out', 'Ran out of time'];
  const csv = [head, ...rows.map(r => [r.cls, r.rank, r.name, ...(adm ? [r.full] : []), r.pts, r.time, r.out, r.timeout])].map(l => l.map(q).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], {type: 'text/csv'}));
  a.download = (G.ST().c.name || 'results').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') + '-results.csv'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function exportText() {
  const by = {}; exportRows().forEach(r => (by[r.cls] = by[r.cls] || []).push(r));
  const medal = n => ['\ud83e\udd47', '\ud83e\udd48', '\ud83e\udd49'][n - 1] || n + '.';
  const txt = `\ud83c\udfc6 ${G.ST().c.name} results${G.dateStr(G.ST().c) ? ' (' + G.dateStr(G.ST().c).replace(/&amp;/g, '&') + ')' : ''}\n` + Object.entries(by).map(([k, rs]) => `\n${k}\n` + rs.map(r => `${medal(r.rank)} ${r.name}: ${r.pts} pts, ${r.time}${r.out ? ' (point out)' : ''}`).join('\n')).join('\n') + '\n\nLowest score wins; ties go to the faster time.';
  try { await navigator.clipboard.writeText(txt); G.toast('Results copied. Paste them into a post.'); }
  catch (e) { const w = document.createElement('textarea'); w.value = txt; document.body.appendChild(w); w.select(); try { document.execCommand('copy'); G.toast('Results copied.'); } catch (x) { G.toast('Could not copy. Use Download CSV instead.'); } w.remove(); }
}
// Results wrap-up: organizers email everyone their results; drivers get a picture of their result to share.
function resultsExtras() {
  const fin = G.ST().scores.filter(s => s.status === 'final'); if (!fin.length) return '';
  const staff = G.STAFF() ? `<div class="card"><b>Wrap-up</b> <span class="sub">${G.ST().live?.resultsMailedAt ? 'Results emailed ' + new Date(G.ST().live.resultsMailedAt).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) : 'Email every driver their runs, scores and placing, with the podiums.'}</span>
    <div class="row"><button class="btn sm" data-a="resmail" data-test="1">Send me a sample</button><button class="btn sm pri" data-a="resmail">Email everyone their results</button></div><div id="resmsg" class="sub" role="status"></div></div>` : '';
  const mine = G.user() ? G.ST().runs.filter(r => G.isMe(r.uid) && fin.some(s => (s.runId || s.id) === r.id)) : [];
  const drv = mine.length ? `<div class="card"><b>Your results</b>${mine.map(r => { const k = G.ST().c.classes.find(x => x.id === r.classId) || {}, me = rankClass(fin.filter(s => s.classId === r.classId)).find(s => (s.runId || s.id) === r.id);
    return `<div class="deck row"><div class="grow">${esc(k.name)} <span class="sub">${esc(G.dn(r))}</span></div><span>${me ? `<b>${ordn(me.rank)}</b> \u00b7 ${me.total} pts` : ''}</span><button class="btn sm" data-a="shareres" data-r="${r.id}">Share</button></div>`; }).join('')}</div>` : '';
  return staff + drv;
}
const ordn = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
// A 1080x1350 picture of one result, shared with the phone's share sheet (or downloaded).
async function shareResult(rid) {
  const c = G.ST().c, r = G.ST().runs.find(x => x.id === rid), fin = G.ST().scores.filter(s => s.status === 'final'), k = c.classes.find(x => x.id === r?.classId) || {};
  const me = rankClass(fin.filter(s => s.classId === r.classId)).find(s => (s.runId || s.id) === rid); if (!me) return;
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350; const g = cv.getContext('2d'), css = getComputedStyle(document.documentElement);
  const bg = css.getPropertyValue('--bg').trim() || '#efe6d2', ink = css.getPropertyValue('--ink').trim() || '#1b1612', acc = css.getPropertyValue('--acc').trim() || '#44d62c';
  g.fillStyle = bg; g.fillRect(0, 0, 1080, 1350); g.fillStyle = acc; g.fillRect(0, 0, 1080, 26); g.fillRect(0, 1324, 1080, 26);
  const img = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  const logo = await img(c.theme === 'rumble' ? 'mrr/logo-full.jpg' : 'icon-512.png');
  if (logo) { const h = 300, w = logo.width * h / logo.height; g.drawImage(logo, (1080 - w) / 2, 80, w, h); }
  g.fillStyle = ink; g.textAlign = 'center';
  const fit = (t, size, y, weight = 800) => { let s = size; do { g.font = `${weight} ${s}px system-ui, sans-serif`; s -= 4; } while (g.measureText(t).width > 960 && s > 20); g.fillText(t, 540, y); };
  fit(c.name, 56, 470); g.globalAlpha = .7; fit(k.name || '', 44, 540, 600); g.globalAlpha = 1;
  g.fillStyle = acc; g.font = '900 260px system-ui, sans-serif'; g.fillText(ordn(me.rank), 540, 820);
  g.fillStyle = ink; fit(`of ${rankClass(fin.filter(s => s.classId === r.classId)).length}`, 44, 880, 600);
  fit(G.dn(r), 72, 1010); fit(`${me.total} pts \u00b7 ${fmtTime(me.timeMs)}`, 60, 1100, 700);
  g.globalAlpha = .6; fit(location.host, 34, 1260, 600); g.globalAlpha = 1;
  const blob = await new Promise(ok => cv.toBlob(ok, 'image/png')), file = new File([blob], `${(k.name || 'result').replace(/[^\w]+/g, '-')}.png`, {type: 'image/png'});
  if (navigator.canShare?.({files: [file]})) { try { await navigator.share({files: [file], title: c.name, text: `${ordn(me.rank)} in ${k.name} at ${c.name}`}); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function podium(rows) {
  const t = rows.slice(0, 3); if (!t.length) return '';
  const order = [t[1], t[0], t[2]], pc = ['p2', 'p1', 'p3'];
  return `<div class="podium">${order.map((r, i) => r ? `<div class="pod ${pc[i]}"><b>${r.rank}</b><div class="nm">${esc(G.dn(r))}</div><div class="sc">${r.total} pts · ${fmtTime(r.timeMs)}${r.pointOut ? ' · OUT' : ''}</div>${prizeLine(r)}</div>` : '<div></div>').join('')}</div>`;
}
function boardHTML(limit = 99) {
  const c = G.ST().c, out = (c.classes || []).map(k => {
    const rows = rankClass(G.ST().scores.filter(s => s.classId === k.id));
    return `<div class="sec">${esc(k.name)}</div>${rows.length ? podium(rows) + (rows.length > 3 ? '<div class="card">' + rows.slice(3, limit).map(r => `<div class="deck row"><b style="width:28px">${r.rank}</b><div class="grow">${esc(G.dn(r))}${r.pointOut ? ' <span class="pill out">OUT</span>' : ''}${r.timedOut ? ' <span class="pill w">time</span>' : ''}</div><b>${r.total}</b><span class="sub" style="width:64px;text-align:right">${fmtTime(r.timeMs)}</span></div>`).join('') + '</div>' : '') : '<div class="card empty">No scores yet</div>'}`;
  }).join('');
  return out || '<div class="empty">No classes yet.</div>';
}
export {exportCSV, exportText, resultsExtras, shareResult, podium, boardHTML};
