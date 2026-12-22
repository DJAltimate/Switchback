// My registrations on a competition page: every upcoming date the signed-in driver is entered in or has asked for,
// with "Edit this date" (that event's Register tab), "Skip this date" (withdraw, or drop a request), "Withdraw from all
// remaining dates", and the whole-series sign-up. Skipping one date never touches the others.
import {syncReg} from './regsync.js';
import {regState, eventStart, eventDays, fmtDays} from './lib/regwindow.js';
import {subId} from './lib/multidate.js';
import {DEMO} from './lib/store.js';
import {saveWithEmail} from './contacts.js';
let G = {};
const CACHE = {};   // compId -> {at, uid, rows, subs}
const esc = s => G.esc(s);
// g: {db, user, esc, toast, contests, seriesName(compId, seriesId), redraw}
export function initMyRegs(g) { G = g; document.addEventListener('click', e => { const t = e.target.closest?.('[data-mr]'); if (t) click(t).catch(x => G.toast('Could not save: ' + (x.message || x))); }); }
const todayKey = () => new Date().toISOString().slice(0, 10);

// The card's place on the page. Shows what it last knew right away and refreshes in the background.
export function myRegsHTML(compId) {
  const u = G.user(); if (!u) return '';
  const c = CACHE[compId];
  if (!c || c.uid !== u.uid || Date.now() - c.at > 20000) load(compId);
  return `<div id="myregs">${c && c.uid === u.uid ? cardHTML(compId) : ''}</div>`;
}
async function load(compId) {
  const u = G.user(), db = G.db(); CACHE[compId] = {...(CACHE[compId] || {}), at: Date.now(), uid: u.uid};
  const evs = (G.contests() || []).filter(c => c.compId === compId && c.published && (eventDays(c).end || '9999') >= todayKey())
    .sort((a, b) => eventStart(a).localeCompare(eventStart(b)));
  const rows = (await Promise.all(evs.map(async c => {
    const e = await db.get(`contests/${c.id}/entries/${u.uid}`).catch(() => null); if (e) return {c, kind: e.withdrawn ? 'skipped' : 'entry', e};
    const q = regState(c).why === 'before' ? await db.get(`contests/${c.id}/requests/${u.uid}`).catch(() => null) : null; return q ? {c, kind: 'request', e: q.entry || {}} : null;
  }))).filter(Boolean);
  const series = [...new Set(evs.map(c => c.seriesId).filter(Boolean))];
  const subs = (await Promise.all(series.map(sid => db.get('seriesSubs/' + subId(compId, sid, u.uid)).catch(() => null)))).filter(Boolean);
  CACHE[compId] = {at: Date.now(), uid: u.uid, rows, subs};
  const el = document.getElementById('myregs'); if (el) el.innerHTML = cardHTML(compId);
}
const classesOf = (c, e) => (c.classes || []).filter(k => Number(e.counts?.[k.id]) || e.wait?.[k.id]?.n).map(k => k.name + (e.wait?.[k.id]?.n ? ' (waitlist)' : ''));
function rowHTML({c, kind, e}) {
  const pill = kind === 'skipped' ? '<span class="pill w">skipped</span>' : kind === 'request' ? '<span class="pill w">requested</span>' : e.present ? '<span class="pill">checked in</span>' : '<span class="pill">registered</span>';
  const cls = classesOf(c, e), open = regState(c).open, days = fmtDays(c);
  const what = kind === 'request' ? `Registration isn\u2019t open yet. You\u2019ll be entered automatically when it opens, and we\u2019ll email you.${cls.length ? ' ' + cls.join(', ') + '.' : ''}`
    : kind === 'skipped' ? (open ? 'You skipped this date. You can register again while registration is open.' : 'You skipped this date.')
    : cls.join(' \u00b7 ') + ' \u00b7 paid at this date\u2019s check-in';
  const btns = kind === 'skipped' ? (open ? `<a class="btn sm" href="#/c/${esc(c.id)}/register">Register again</a>` : '')
    : e.present ? '' : `${kind === 'entry' ? `<a class="btn sm" href="#/c/${esc(c.id)}/register">Edit this date</a>` : ''}<button class="btn sm warn" data-mr="skip" data-cid="${esc(c.id)}">Skip this date</button>`;
  return `<div class="myreg"><div class="row" style="justify-content:space-between;align-items:flex-start"><span><b>${esc(c.name)}</b>${days && !c.name.includes(days) ? `<br><span class="sub">${esc(days)}</span>` : ''}</span>${pill}</div>
    <div class="sub">${esc(what)}</div>${btns ? `<div class="row">${btns}</div>` : ''}</div>`;
}
function cardHTML(compId) {
  const x = CACHE[compId]; if (!x?.rows?.length && !x?.subs?.length) return '';
  const live = x.rows.filter(r => (r.kind === 'entry' && !r.e.present) || r.kind === 'request');
  return `<div class="card myregs"><h2>My registrations</h2>${x.rows.map(rowHTML).join('')}
    ${x.subs.map(s => `<p class="sub">You\u2019re signed up for the whole ${esc(G.seriesName(compId, s.seriesId) || 'series')}: dates added later are added for you, with an email. <button class="linkbtn" data-mr="unsub" data-id="${esc(s.id)}" data-c="${esc(compId)}">Stop adding new dates</button></p>`).join('')}
    ${live.length > 1 ? `<p><button class="btn warn" data-mr="all" data-c="${esc(compId)}">Withdraw from all remaining dates</button></p>` : ''}
    <p class="sub">Spots you give up go to the next person on that date\u2019s waitlist.</p></div>`;
}
// Withdraw from one date (the same change as the Withdraw button on the event's Register tab), or drop a request.
async function skip(c, quiet) {
  const db = G.db(), uid = G.user().uid, row = Object.values(CACHE).flatMap(x => x.rows || []).find(r => r.c.id === c.id);
  if (!row) return;
  if (row.kind === 'request') await db.del(`contests/${c.id}/requests/${uid}`);
  else if (row.kind === 'entry' && !row.e.present) {
    const {id: _i, ...rest} = row.e;
    await saveWithEmail(db, c.id, uid, G.user().email, `contests/${c.id}/entries/${uid}`, {...rest, counts: {}, wait: {}, withdrawn: true, ts: Date.now()});
    syncReg({db}, c.id, uid);
    if (!DEMO) fetch('/api/reg-sync', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: c.id})}).catch(() => {});
  }
  if (!quiet) G.toast(`Skipped ${c.name}.`);
}
async function click(t) {
  const a = t.dataset.mr, find = id => (G.contests() || []).find(c => c.id === id);
  if (a === 'skip') { const c = find(t.dataset.cid); if (!c || !confirm(`Skip ${c.name}? Your other dates stay as they are.${regState(c).open ? ' You can register again while registration is open.' : ''}`)) return; t.disabled = true; await skip(c); }
  else if (a === 'all') {
    const x = CACHE[t.dataset.c], l = (x?.rows || []).filter(r => (r.kind === 'entry' && !r.e.present) || r.kind === 'request');
    if (!l.length || !confirm(`Withdraw from all ${l.length} remaining dates? This can\u2019t be undone for dates whose registration has closed.`)) return;
    t.disabled = true; for (const r of l) await skip(r.c, true);
    for (const s of x.subs || []) await G.db().del('seriesSubs/' + s.id).catch(() => {});
    G.toast(`Withdrew from ${l.length} dates.`);
  }
  else if (a === 'unsub') { if (!confirm('Stop adding new dates of this series for you? Dates you\u2019re already in stay as they are.')) return; await G.db().del('seriesSubs/' + t.dataset.id); G.toast('New dates won\u2019t be added for you.'); }
  else return;
  const compId = t.dataset.c || find(t.dataset.cid)?.compId; if (compId) { delete CACHE[compId]; await load(compId); }
}
