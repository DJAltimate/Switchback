// The results and prizes email: who gets it, what it says and when it goes out. Shared by the organizer's preview
// (public/resultsmail.js) and the server that sends it (src/resultsmail.js), so the preview is the real email.
//  Winners get one email with their prizes on top and their results below; everyone else gets their results.
//  One email per address, so a parent gets one covering all their youth drivers.
import {rankClass, fmtTime} from './scoring.js';
import {engraveText} from './engrave.js';
import {tzOf, eventDays, localMs, fmtDays} from './regwindow.js';
import {practiceNote} from './practice.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
const className = (c, id) => (c.classes || []).find(k => k.id === id)?.name || '';
const listOf = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const okEmail = e => /^[^\s@<>,]+@[^\s@<>,]+\.[^\s@<>,]+$/.test(e || '');

// ---------- when ----------
export const HOLD_UNTIL = '18:00';
const DAY = 864e5, SOON = 2 * 3600e3;
// On a contest day the emails wait until 6 PM in the event's time zone. Resend's free plan allows 100 emails a day and
// starts a new day at midnight UTC, which is 6 PM Central in winter but 7 PM in summer, so when that moment falls within
// two hours after 6 PM they wait for it. Returns the time to send at, or 0 for right away.
export function holdUntil(c, now = Date.now()) {
  const tz = tzOf(c), {start, end} = eventDays(c); if (!start || c.practice) return 0;   // practice: see them right away
  const today = new Intl.DateTimeFormat('en-CA', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(now));
  if (today < start || today > end) return 0;
  const six = localMs(today, HOLD_UNTIL, tz), reset = Math.ceil(six / DAY) * DAY, at = reset - six <= SOON ? reset : six;
  return now < at ? at : 0;
}

// ---------- which prizes have been told ----------
// Told = the winner it has now was sent it. After a change of winner the prize counts as not sent.
export const winKey = w => String(w?.scoreId || w?.uid || '');
export const isTold = (c, p) => !!c?.prizeNotified?.[p.id] && (c.prizeNotifiedTo?.[p.id] == null || c.prizeNotifiedTo[p.id] === winKey(p.winner));

// ---------- who ----------
export const awardLabel = (c, p) => p.award?.type === 'place' ? `${ord(Number(p.award.place))} in ${className(c, p.award.classId) || 'your class'}` : p.award?.type === 'bis' ? `Best in Show (${p.award.scale})` : p.award?.type === 'raffle' ? 'a raffle prize' : (p.award?.title || 'a special award');
const awardTitle = (c, p) => p.award?.type === 'place' ? `${ord(Number(p.award.place))} place, ${className(c, p.award.classId)}` : p.award?.type === 'raffle' ? 'Raffle' : awardLabel(c, p);

export function mailPlan({c, entries = [], runs = [], scores = [], prizes = [], codes = {}}) {
  const fin = scores.filter(s => s.status === 'final'), scored = new Set(fin.map(s => s.classId));
  const won = new Map(); prizes.forEach(p => { if (p.winner?.uid) won.set(p.winner.uid, [...(won.get(p.winner.uid) || []), p]); });
  const drove = new Set(runs.filter(r => r.state === 'done').map(r => r.uid)), groups = new Map(), noEmail = [];
  for (const e of entries) {
    if (!drove.has(e.id) && !won.has(e.id)) continue;
    if (!okEmail(e.email)) { noEmail.push({name: e.name || '', prizes: (won.get(e.id) || []).map(p => p.title)}); continue; }
    const key = e.email.trim().toLowerCase(), g = groups.get(key) || {id: e.id, email: e.email.trim(), name: e.name || '', uids: [], prizes: []};
    g.uids.push(e.id); g.prizes.push(...(won.get(e.id) || [])); groups.set(key, g);
  }
  // Winners with no registration behind them, such as a name typed in for the raffle.
  prizes.forEach(p => { if (p.winner && !p.winner.tie && !entries.some(e => e.id === p.winner.uid)) noEmail.push({name: p.winner.display || '', prizes: [p.title]}); });
  const at = p => { const i = (c.classes || []).findIndex(k => k.id === p.award?.classId); return p.award?.type === 'place' ? (Number(p.award.place) || 9) * 100 + i : 1e4; };
  const people = [...groups.values()]; people.forEach(g => g.prizes.sort((a, b) => at(a) - at(b)));
  const why = p => p.winner?.tie ? 'tie to settle' : p.award?.type !== 'place' ? 'no winner yet' : !scored.has(p.award.classId) ? 'no results in this class' : c.prizeFinal?.[p.award.classId] ? 'no finisher for this place' : 'results not final';
  return {people, winners: people.filter(g => g.prizes.length), others: people.filter(g => !g.prizes.length), noEmail,
    notFinal: (c.classes || []).filter(k => scored.has(k.id) && !c.prizeFinal?.[k.id]).map(k => k.name),
    unassigned: prizes.filter(p => !p.winner || p.winner.tie).map(p => ({id: p.id, title: p.title, award: awardTitle(c, p), why: why(p)})),
    noCode: prizes.filter(p => p.kind === 'egift' && p.winner && !p.winner.tie && !codes[p.id]?.code).map(p => ({id: p.id, title: p.title, name: p.winner.display || ''}))};
}

// ---------- the email ----------
// One prize as a table row: title, sponsor, details, trophy text, and the e-gift code with its terms.
export function prizeRow(c, p, k, {lead = '', note = ''} = {}) {
  const trophy = engraveText(p, c, p.award?.type === 'place' ? className(c, p.award.classId) : '', fmtDays(c));
  return `<tr><td style="padding:10px 0;border-top:1px solid #ddd">${lead ? `<span style="color:#666">${esc(lead)}</span><br>` : ''}<b>${esc(p.title)}</b>${p.sponsor ? ` <span style="color:#666">from ${esc(p.sponsor)}</span>` : ''}${p.about ? `<br><span style="color:#666">${esc(p.about)}</span>` : ''}${trophy ? `<br><span style="color:#444">Trophy reads: <i>${esc(trophy)}</i></span>` : ''}${note ? `<br><span style="color:#444">${esc(note)}</span>` : ''}
      ${k?.code ? `<div style="margin-top:8px;padding:10px 12px;background:#f4efe6;border-radius:8px"><div style="font-size:12px;color:#666">Your code</div><div style="font-family:monospace;font-size:18px;font-weight:700;letter-spacing:1px">${esc(k.code)}</div>${k.noExpiry ? '<div style="font-size:12px;color:#666">Doesn’t expire</div>' : k.expires ? `<div style="font-size:12px;color:#666">Use by ${esc(k.expires)}</div>` : ''}${k.terms ? `<div style="font-size:12px;color:#444;margin-top:6px;white-space:pre-line">${esc(k.terms)}</div>` : ''}</div>` : ''}</td></tr>`;
}
// g = one person from mailPlan. Returns {subject, html}.
export function personEmail({c, runs = [], scores = [], codes = {}}, g, site) {
  const rows = runs.filter(r => g.uids.includes(r.uid) && r.state === 'done').map(r => {
    const k = (c.classes || []).find(x => x.id === r.classId) || {}, ranked = rankClass(scores.filter(s => s.classId === r.classId && s.status === 'final')), me = ranked.find(s => (s.runId || s.id) === r.id);
    return {k, r, me, of: ranked.length, podium: ranked.slice(0, 3)};
  });
  const first = String(g.name).split(' ')[0] || 'there', win = g.prizes.length > 0, best = rows.filter(x => x.me).sort((a, b) => a.me.rank - b.me.rank)[0];
  // A youth driver's prize says whose it is; when only youth drivers won, the email congratulates them.
  const kidOf = p => { const r = runs.find(x => x.id === p.winner?.scoreId); return r && r.kid != null ? String(p.winner.display || r.display || '').replace(/ \(.*$/, '') : ''; };
  const kids = [...new Set(g.prizes.map(kidOf))], theirs = win && kids.every(Boolean), who = theirs ? listOf(kids) : 'You';
  const note = p => p.handoff === 'picked' ? 'Already picked up. Enjoy!' : p.handoff === 'shipped' ? `Shipped${p.tracking ? ', tracking ' + p.tracking : ''}.` : p.kind === 'egift' && !codes[p.id]?.code ? 'Your code is on its way. It will show in My garage.' : '';
  const ship = g.prizes.some(p => ['ship', 'owed'].includes(p.handoff) && p.kind !== 'egift'), pickup = g.prizes.some(p => (p.handoff || 'pending') === 'pending' && p.kind !== 'egift');
  const podiums = [...new Map(rows.map(x => [x.k.id, x])).values()];
  const html = `<div style="font-family:system-ui,sans-serif;max-width:620px">${practiceNote(c)}
  ${win ? `<h2>Congratulations, ${esc(theirs ? listOf(kids) : first)}!</h2>
  <p>${theirs ? `Hi ${esc(first)}, here’s what ${esc(who)}` : 'Here’s what you'} won at <b>${esc(c.name)}</b>.</p>
  <h3 style="margin-bottom:6px">${theirs ? 'Prizes' : 'Your prizes'}</h3>
  <table style="border-collapse:collapse;width:100%">${g.prizes.map(p => prizeRow(c, p, codes[p.id], {lead: awardTitle(c, p) + (kidOf(p) ? ` (${kidOf(p)})` : ''), note: note(p)})).join('')}</table>
  ${pickup ? '<p>If you haven’t picked up your prize yet, stop by the prize table. If you’ve already left, reply to this email and we’ll sort it out.</p>' : ''}
  ${ship ? `<p>We’ll ship what you didn’t take home. Please check your shipping address in <a href="${site}/#/me">My garage → My prizes</a>.</p>` : ''}`
    : `<h2>${esc(c.name)}: your results</h2>
  <p>Hi ${esc(first)}, thanks for driving${best && best.me.rank <= 3 ? `, and congratulations on <b>${ord(best.me.rank)} place</b> in ${esc(best.k.name)}` : ''}!</p>`}
  ${rows.length ? `${win ? '<h3 style="margin-bottom:6px">Your results</h3>' : ''}<table style="border-collapse:collapse;width:100%">${rows.map(x => `<tr><td style="padding:8px 0;border-top:1px solid #ddd"><b>${esc(x.k.name)}</b><br><span style="color:#666">${esc(x.r.display)}${x.r.carName ? ' &middot; ' + esc(x.r.carName) : ''}</span></td>
    <td style="padding:8px 0;border-top:1px solid #ddd;text-align:right">${x.me ? `<b>${ord(x.me.rank)}</b> of ${x.of}<br>${x.me.total} pts &middot; ${fmtTime(x.me.timeMs)}${x.me.timedOut ? ' (timed out)' : ''}` : '<span style="color:#666">no score</span>'}</td></tr>`).join('')}</table>
  <h3>Podiums</h3>${podiums.map(x => `<p><b>${esc(x.k.name)}</b><br>${x.podium.map(s => `${ord(s.rank)}: ${esc(s.display)} (${s.total} pts, ${fmtTime(s.timeMs)})`).join('<br>') || 'No scores'}</p>`).join('')}` : ''}
  <p><a href="${site}/#/c/${c.id}/results">Full results</a> &middot; <a href="${site}/#/me">${win ? 'Your garage and prizes' : 'Your garage and history'}</a></p></div>`;
  return {subject: win ? `${who} won at ${c.name}! ${theirs ? 'Prizes' : 'Your prizes'} and results` : `${c.name}: your results`, html};
}
