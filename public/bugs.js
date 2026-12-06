// Bug reporting: a "Report a bug" form for everyone, and an admin inbox at #/bugs.
// Reports are saved to Firestore (collection "bugs", create-only for the public, read/manage for admins)
// and, when the Worker has BUG_EMAIL set, also emailed to you through /api/bug.
const BUILD = '2026-12-06';
const errs = [];
const keep = m => { errs.push(String(m).slice(0, 300)); if (errs.length > 10) errs.shift(); };
addEventListener('error', e => keep(`${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}`));
addEventListener('unhandledrejection', e => keep('Unhandled: ' + (e.reason?.message || e.reason)));
const ce = console.error; console.error = (...a) => { try { keep(a.map(x => x?.message || x).join(' ')); } catch (e) {} ce.apply(console, a); };

let G = {};
export function initBugs(deps) {
  G = deps;
  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
}
const $ = s => document.querySelector(s);
const SEV = {minor: 'Minor / cosmetic', broken: 'Something is broken', blocking: 'Blocking: I can’t do my job'};

function context() {
  const u = G.user();
  return {page: location.hash || '#/', theme: document.documentElement.dataset.theme || 'default', role: u ? (u.admin ? 'admin' : 'signed-in') : 'visitor',
    ua: navigator.userAgent.slice(0, 200), viewport: `${innerWidth}x${innerHeight}`, online: navigator.onLine, build: BUILD, errors: errs.slice().join(' | ').slice(0, 1500)};
}
function openForm() {
  if ($('#bugm')) return;
  const u = G.user(), d = document.createElement('div'); d.id = 'bugm'; d.className = 'bugm';
  d.innerHTML = `<div class="card bugc" role="dialog" aria-modal="true" aria-label="Report a bug"><h2>Report a bug</h2>
  <label class="f">What went wrong?</label><textarea id="bg-msg" rows="4" maxlength="2000" placeholder="What did you do, and what happened?"></textarea>
  <label class="f">What did you expect? <span class="muted">(optional)</span></label><textarea id="bg-exp" rows="2" maxlength="1000"></textarea>
  <label class="f">How bad is it?</label><select id="bg-sev">${Object.entries(SEV).map(([k, v]) => `<option value="${k}" ${k === 'broken' ? 'selected' : ''}>${G.esc(v)}</option>`).join('')}</select>
  <label class="f">Your email <span class="muted">(optional, so we can reply)</span></label><input type="email" id="bg-em" maxlength="120" value="${G.esc(u?.email || '')}">
  <input type="text" id="bg-hp" tabindex="-1" autocomplete="off" class="bghp" aria-hidden="true">
  <p class="note">We automatically include the page you’re on, your device type and any recent error messages. We don’t include your name or registration.</p>
  <div id="bg-st" class="note" hidden></div>
  <div class="row"><button class="btn pri grow" data-bug="send">Send report</button><button class="btn" data-bug="close">Cancel</button></div></div>`;
  document.body.appendChild(d); $('#bg-msg').focus();
}
const closeForm = () => $('#bugm')?.remove();
async function send() {
  const msg = $('#bg-msg').value.trim(), st = $('#bg-st'), say = t => { st.hidden = false; st.textContent = t; };
  if ($('#bg-hp').value) return closeForm();                       // a bot filled the hidden field
  if (msg.length < 5) return say('Please describe what went wrong (a few words is fine).');
  const last = Number(localStorage.getItem('sb_bug_ts') || 0);
  if (Date.now() - last < 30000) return say('You just sent a report. Please wait a few seconds before sending another.');
  const u = G.user(), rep = {msg, expected: $('#bg-exp').value.trim(), severity: $('#bg-sev').value, email: $('#bg-em').value.trim(), ctx: context(), ts: Date.now(), status: 'new', uid: u?.uid || ''};
  try { await G.db().add('bugs', rep); } catch (e) { return say('Could not send the report: ' + (e.message || e)); }
  localStorage.setItem('sb_bug_ts', String(Date.now()));
  fetch('/api/bug', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(rep)}).catch(() => {});   // optional email to the organizer
  $('#bugm .bugc').innerHTML = '<h2>Thank you!</h2><p>Your report was sent. We read every one.</p><button class="btn pri" data-bug="close">Close</button>';
}
function onClick(e) {
  const t = e.target.closest('[data-bug]'); if (!t) return;
  const a = t.dataset.bug;
  if (a === 'open') openForm(); else if (a === 'close') closeForm(); else if (a === 'send') send();
  else if (a === 'test') testEmail();
  else if (a === 'del' && confirm('Delete this report?')) G.db().del('bugs/' + t.dataset.id);
}
async function testEmail() {
  const n = $('#bgtest'); n.hidden = false; n.textContent = 'Sending\u2026';
  try {
    const r = await fetch('/api/bug', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({msg: 'Test email from the Bugs page. If you can read this, bug emails work.', severity: 'minor', email: '', ctx: context()})});
    const j = await r.json(); n.textContent = (j.sent ? 'OK: ' : 'Not sent: ') + j.reason;
  } catch (e) { n.textContent = 'Not sent: the /api/bug endpoint did not answer (' + (e.message || e) + '). This is normal in demo mode or if the Worker has not redeployed.'; }
}
function onChange(e) { const t = e.target; if (t.dataset?.bugstatus) G.db().set('bugs/' + t.dataset.bugstatus, {status: t.value}); }

// ---- admin inbox ----
export function bugsPage(app, unsubs) {
  const user = G.user(); if (!user?.admin) { location.hash = '#/'; return; }
  app.innerHTML = '<h1>Bug reports</h1><div class="row"><button class="btn sm" data-bug="test">Send test email</button></div><div id="bgtest" class="note" hidden></div><div class="row"><select id="bgf"><option value="open">New and seen</option><option value="new">New only</option><option value="all">All</option></select></div><div id="bglist"><p class="muted">Loading…</p></div>';
  let rows = [];
  const draw = () => {
    const f = $('#bgf').value, v = rows.filter(r => f === 'all' || (f === 'new' ? r.status === 'new' : r.status !== 'fixed')).sort((a, b) => b.ts - a.ts);
    $('#bglist').innerHTML = v.length ? v.map(r => `<div class="card bugrow ${r.severity}"><div class="row"><b class="grow">${G.esc(SEV[r.severity] || r.severity)}</b><span class="muted">${new Date(r.ts).toLocaleString()}</span></div>
      <p class="rules">${G.esc(r.msg)}</p>${r.expected ? `<p class="muted"><b>Expected:</b> ${G.esc(r.expected)}</p>` : ''}
      <div class="muted">${r.email ? 'From ' + G.esc(r.email) + ' · ' : ''}${G.esc(r.ctx?.role || '')} · <a href="${G.esc(location.pathname + (r.ctx?.page || ''))}">${G.esc(r.ctx?.page || '')}</a></div>
      <details><summary>Technical details</summary><div class="note">Device: ${G.esc(r.ctx?.ua)}<br>Screen: ${G.esc(r.ctx?.viewport)} · Theme: ${G.esc(r.ctx?.theme)} · Build: ${G.esc(r.ctx?.build)} · Online: ${G.esc(r.ctx?.online)}<br>Recent errors: ${G.esc(r.ctx?.errors || 'none')}</div></details>
      <div class="row"><select data-bugstatus="${r.id}">${['new', 'seen', 'fixed'].map(s => `<option ${r.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select><button class="btn sm warn" data-bug="del" data-id="${r.id}">Delete</button></div></div>`).join('') : '<div class="empty">No reports here.</div>';
  };
  $('#bgf').onchange = draw;
  unsubs.push(G.db().watch('bugs', r => { rows = r; draw(); }));
}
export function watchBugCount(cb) { return G.db().watch('bugs', r => cb(r.filter(x => x.status === 'new').length)); }
