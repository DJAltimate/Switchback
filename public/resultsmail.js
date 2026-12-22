// The "Results and prizes email" card (Results tab and Manage → Prizes): one button that emails every driver, with a
// preview, a list of prizes nobody has yet, and the send time with Cancel while the emails wait for 6 PM on a contest
// day. Who gets what is in lib/resultsmail.js; the server (src/resultsmail.js) does the sending and keeps
// contest.resultsMail up to date.
import {mailPlan, personEmail, holdUntil, winKey} from './lib/resultsmail.js';
import {withEmails} from './lib/contacts.js';
import {tzOf} from './lib/regwindow.js';
import {ask} from './lib/ask.js';
let G = {}, PV = null, busy = false;
const $ = s => document.querySelector(s), esc = s => G.esc(s), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export function initResultsMail(g) {
  G = g;
  document.addEventListener('click', e => { const t = e.target.closest('[data-rm]'); if (t) click(t).catch(x => G.toast('Could not do that: ' + (x?.message || x))); });
  document.addEventListener('change', e => { if (e.target.id === 'rm_who') showEmail(); });
}
const data = codes => ({c: {...G.ST.c, id: G.ST.cid}, entries: withEmails(G.ST.entries, G.ST.contacts), runs: G.ST.runs || [], scores: G.ST.scores || [], prizes: G.ST.prizes || [], codes: codes || {}});
const when = ms => new Intl.DateTimeFormat('en-US', {timeZone: tzOf(G.ST.c), weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'}).format(new Date(ms));
const clock = ms => new Intl.DateTimeFormat('en-US', {timeZone: tzOf(G.ST.c), hour: 'numeric', minute: '2-digit'}).format(new Date(ms));
const nextReset = () => (Math.floor(G.now() / 864e5) + 1) * 864e5;   // the email plan's day starts at midnight UTC
// Sent, as far as the prizes are concerned: from then on a prize email is for late changes only.
export const mailSent = c => c?.resultsMail?.state === 'sent';

export function resultsMailCard() {
  if (!G.STAFF()) return ''; const c = G.ST.c, m = c.resultsMail || {}, p = mailPlan(data()), old = !m.state && G.ST.live?.resultsMailedAt;
  if (!p.people.length && !p.notFinal.length && !m.state) return '';
  const btn = (a, label, cls = '') => `<button class="btn sm ${cls}" data-rm="${a}">${label}</button>`;
  let body, btns;
  if (m.state === 'held') {
    body = m.wait ? `<div class="note"><b>Waiting:</b> ${esc(m.wait)} ${m.wait.includes(', ') ? 'are' : 'is'} not marked final any more. The emails go out once every class is final again.</div>`
      : `<div class="note"><b>Going out ${esc(when(m.sendAt))}</b>, or within a few minutes after. ${plural(m.of, 'email')}, with the winners and prizes as they are then.</div>`;
    btns = btn('preview', 'Preview') + btn('cancel', 'Cancel');
  } else if (m.state === 'sending') {
    body = `<div class="note">${m.wait ? `<b>Paused:</b> ${esc(m.wait)} not marked final any more. ` : ''}Sent ${m.n || 0} of ${m.of}. ${m.err === 'limit' ? `Today’s email limit is used up, so the rest go out by themselves after ${esc(clock(nextReset()))}.` : m.err ? `The rest are tried again every 10 minutes. ${esc(m.err)}` : 'The rest are on their way.'}</div>`;
    btns = btn('preview', 'Preview');
  } else if (m.state === 'sent' || old) {
    body = `<p class="sub">Emailed ${m.state === 'sent' ? plural(m.n, 'person').replace('persons', 'people') + ' ' : ''}${esc(when(m.sentAt || old))}. If a prize changes hands now, send that winner a prize email from <a href="#/c/${esc(G.ST.cid)}/prizes">Manage → Prizes</a>.</p>`;
    btns = btn('preview', 'Preview or send again');
  } else {
    body = `${m.err ? `<div class="note">These emails were stopped after three days without going out${m.n ? ` (${m.n} of ${m.of} were sent)` : ''}. Preview and send again when ready.</div>` : ''}<p class="sub">One email each: winners get their prizes and results together, everyone else gets their results. On a contest day they go out at 6 PM or later.</p>
      ${p.notFinal.length ? `<div class="note">First mark these classes final in <a href="#/c/${esc(G.ST.cid)}/prizes">Manage → Prizes</a>: ${p.notFinal.map(esc).join(', ')}.</div>` : ''}`;
    btns = btn('preview', 'Preview and send', p.notFinal.length ? '' : 'pri');
  }
  return `<div class="card rmcard"><b>Results and prizes email</b>${body}<div class="row wrap">${btns}${btn('test', 'Send me a test')}</div></div>`;
}

async function preview() {
  const codes = Object.fromEntries((await G.db.list(`contests/${G.ST.cid}/prizeCodes`).catch(() => [])).map(k => [k.id, k]));
  const d = data(codes), p = mailPlan(d), m = G.ST.c.resultsMail || {}, going = ['held', 'sending'].includes(m.state), again = m.state === 'sent' || (!m.state && !!G.ST.live?.resultsMailedAt), at = holdUntil(d.c, G.now());
  PV = {d, p, again};
  const list = (title, items, note) => items.length ? `<details class="note" ${items.length <= 6 ? 'open' : ''}><summary><b>${title}</b></summary><ul class="rmlist">${items.join('')}</ul>${note ? `<div class="sub">${note}</div>` : ''}</details>` : '';
  const lost = p.noEmail.filter(x => x.prizes.length), quiet = p.noEmail.filter(x => !x.prizes.length);
  const opts = (label, l, off) => l.length ? `<optgroup label="${label}">${l.map((g, i) => `<option value="${off + i}">${esc(g.name)}</option>`).join('')}</optgroup>` : '';
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'rmm';
  ov.innerHTML = `<div class="modalbox" role="dialog" aria-label="Results and prizes email"><h2 style="margin-top:0">Results and prizes email</h2>
    <p>${plural(p.people.length, 'email')}: ${plural(p.winners.length, 'winner')} with prizes and results, ${p.others.length} with results only.</p>
    ${p.notFinal.length ? `<div class="note"><b>Not ready to send.</b> Mark these classes final first: ${p.notFinal.map(esc).join(', ')}.</div>` : ''}
    ${list(`${plural(p.unassigned.length, 'prize')} without a winner`, p.unassigned.map(x => `<li><b>${esc(x.title)}</b> <span class="sub">${esc(x.award)}: ${esc(x.why)}</span></li>`), 'You can still send. A prize given out later can have its own email.')}
    ${list('Gift cards with no code entered', p.noCode.map(x => `<li><b>${esc(x.title)}</b> <span class="sub">for ${esc(x.name)}</span></li>`), 'Their email says the code is on its way.')}
    ${list('Winners to tell in person (no email)', lost.map(x => `<li><b>${esc(x.name || 'No name')}</b> <span class="sub">${x.prizes.map(esc).join(', ')}</span></li>`))}
    ${quiet.length ? `<p class="sub">No email address: ${quiet.map(x => esc(x.name)).join(', ')}.</p>` : ''}
    ${p.people.length ? `<label class="f" for="rm_who">Preview the email to</label><select id="rm_who">${opts('Winners', p.winners, 0)}${opts('Everyone else', p.others, p.winners.length)}</select>
    <div class="sub rmsubj" id="rm_subj"></div><iframe id="rm_mail" class="rmmail" sandbox="" title="Email preview"></iframe>` : '<p class="muted">Nobody with an email has finished a run yet.</p>'}
    <div class="sub" id="rm_err" role="status"></div>
    ${going || !p.people.length || p.notFinal.length ? '' : `<p class="sub">${at ? `They wait until <b>${esc(when(at))}</b>. You can cancel until then.` : 'They go out right away.'}</p>`}
    <div class="row wrap">${going || !p.people.length || p.notFinal.length ? '' : `<button class="btn pri" data-rm="send">${again ? 'Send again to everyone' : at ? `Send at ${esc(clock(at))}` : 'Send results and prizes'}</button>`}<button class="btn" data-rm="close">${going ? 'Close' : 'Not now'}</button></div></div>`;
  $('#rmm')?.remove(); document.body.appendChild(ov); showEmail();
}
function showEmail() {
  const g = PV && [...PV.p.winners, ...PV.p.others][Number($('#rm_who')?.value || 0)]; if (!g) return;
  const e = personEmail(PV.d, g, location.origin);
  $('#rm_subj').innerHTML = `<b>Subject:</b> ${esc(e.subject)}`; $('#rm_mail').srcdoc = `<body style="margin:14px;background:#fff;color:#111">${e.html}</body>`;
}
async function api(body) {
  const r = await fetch('/api/results-email', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: G.ST.cid, idToken: await G.db.idToken(), ...body})}), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'status ' + r.status); return j;
}
// Demo mode has no server, so the event is marked the way the server would.
async function demoSend(p) {
  const now = G.now(), at = holdUntil(G.ST.c, now), won = p.winners.flatMap(g => g.prizes), base = {sendAt: at || now, at: now, of: p.people.length};
  if (!at) await G.db.set('contests/' + G.ST.cid, {prizeNotified: Object.fromEntries(won.map(x => [x.id, now])), prizeNotifiedTo: Object.fromEntries(won.map(x => [x.id, winKey(x.winner)]))});
  await G.db.set('contests/' + G.ST.cid, {resultsMail: {...base, n: at ? 0 : p.people.length, state: at ? 'held' : 'sent', ...(at ? {} : {sentAt: now})}});
}
async function click(t) {
  const a = t.dataset.rm;
  if (a === 'close') { $('#rmm')?.remove(); PV = null; return; }
  if (a === 'preview') return preview();
  if (busy) return;
  if (a === 'send' && PV.again && await ask({title: 'Send again?', message: 'Everyone already got this email. Send it to all of them a second time?', input: false, ok: 'Send again'}) === null) return;
  busy = true; t.disabled = true;
  try {
    if (a === 'test') { if (G.demo) return G.toast('Demo mode: nothing is actually sent.'); G.toast('Sending a test to you…'); const j = await api({mode: 'test'}); G.toast(j.sent === 2 ? 'Two samples sent to your email: a winner’s and a non-winner’s.' : 'A sample was sent to your email.'); }
    if (a === 'cancel') { G.demo ? await G.db.set('contests/' + G.ST.cid, {resultsMail: {state: 'cancelled', at: G.now()}}) : await api({mode: 'cancel'}); G.toast('Cancelled. Nothing was sent.'); }
    if (a === 'send') {
      const err = $('#rm_err'); err.textContent = 'Sending…';
      try {
        const j = G.demo ? await demoSend(PV.p) : await api({mode: 'send', again: PV.again});
        $('#rmm')?.remove(); PV = null; const at = G.demo ? holdUntil(G.ST.c, G.now()) : j.held && j.sendAt;
        G.toast(at ? `Set for ${when(at)}.` : G.demo ? 'Demo mode: nothing is actually sent.' : `Sent ${j.sent} of ${j.of}.${j.error ? ' ' + j.error + ' The rest go out by themselves.' : ''}`);
      } catch (x) { err.textContent = 'Not sent: ' + x.message; }
    }
  } finally { busy = false; t.disabled = false; }
}
