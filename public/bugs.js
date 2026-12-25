// Bug reporting: a "Report a bug" form for everyone, and an admin inbox at #/bugs.
// Reports are saved to Firestore (collection "bugs", create-only for the public, read/manage for admins)
// and, when the Worker has BUG_EMAIL set, also emailed to you through /api/bug.
import {BUILD} from './build.js';
import {emailsBox} from './contacts.js';
const errs = [];
const keep = m => { errs.push(String(m).slice(0, 300)); if (errs.length > 10) errs.shift(); };
addEventListener('error', e => keep(`${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}`));
addEventListener('unhandledrejection', e => keep('Unhandled: ' + (e.reason?.message || e.reason)));
const ce = console.error; console.error = (...a) => { try { keep(a.map(x => x?.message || x).join(' ')); } catch (e) {} ce.apply(console, a); };

// ---------- activity log: the last 60 things the app did, for bug reports ----------
const LOG = [], FEEDS = {}; let hiddenAt = null, lastHidden = 0;
const t0 = Date.now(), stamp = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
export function blog(msg) { LOG.push(stamp() + ' ' + String(msg).slice(0, 160)); if (LOG.length > 60) LOG.shift(); }
const short = p => String(p || '').replace(/^contests\/[^/]+\/?/, '').replace(/\/([\w-]{6,})$/, (m, id) => '/' + id.slice(-6)) || 'contest';
addEventListener('sb-write', e => { const {p, phase, err} = e.detail || {}; blog(`save ${phase}: ${short(p)}${err ? ' (' + err + ')' : ''}`); });
addEventListener('online', () => blog('online')); addEventListener('offline', () => blog('offline'));
addEventListener('hashchange', () => blog('page ' + location.hash));
document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); blog('went to background'); } else { if (hiddenAt) lastHidden = Date.now() - hiddenAt; hiddenAt = null; blog(`came back after ${(lastHidden / 1000).toFixed(1)}s`); } });
// A live data feed delivered an update (logged at most once a second per feed).
export function feedSeen(p) { const k = short(p).replace(/\/[^/]*$/, m => m.length > 8 ? '' : m), n = Date.now(); if (!FEEDS[k] || n - FEEDS[k] > 1000) blog('data: ' + k); FEEDS[k] = n; }
function feedAges() { const n = Date.now(); return Object.fromEntries(Object.entries(FEEDS).map(([k, v]) => [k, Math.round((n - v) / 100) / 10 + 's ago'])); }

// The page is drawn by our own copy of html2canvas-pro, loaded only when someone ticks "attach a screenshot". (Plain
// html2canvas gives up on any page that uses color-mix() in its styles, which is most of the busy ones.)
const SHOT_MAX = 350000;   // characters; firestore.rules refuses a report whose picture is over 360,000
let shotLib = null;
function loadShotLib() {
  return shotLib || (shotLib = new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'lib/html2canvas-pro.js'; s.onload = () => ok(window.html2canvas);
    s.onerror = () => { shotLib = null; s.remove(); no(new Error('the picture tool did not load')); }; document.head.appendChild(s);
  }));
}
// A JPEG of a canvas or image that fits in a report: lower quality first, then a smaller picture.
function fitJpeg(src, w, h) {
  const cv = document.createElement('canvas'), x = cv.getContext('2d');
  for (let k = Math.min(1, 16000 / Math.max(w, h), Math.sqrt(12e6 / (w * h))); k > 0.05; k *= 0.75) {
    cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k)); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(src, 0, 0, cv.width, cv.height);
    for (const q of [0.7, 0.5, 0.35]) { const url = cv.toDataURL('image/jpeg', q); if (url.startsWith('data:image/jpeg;base64,') && url.length <= SHOT_MAX) return url; }
  }
  throw new Error('the picture was too big');
}
// Phones short on memory can hand back an empty canvas instead of an error, so one flat color counts as a failure.
function isBlank(src) {
  const c = document.createElement('canvas'); c.width = c.height = 40; const x = c.getContext('2d'); x.drawImage(src, 0, 0, 40, 40);
  const d = x.getImageData(0, 0, 40, 40).data; for (let i = 4; i < d.length; i++) if (Math.abs(d[i] - d[i % 4]) > 4) return false;
  return true;
}
// The picture tool draws what is folded away inside a closed <details> over whatever comes next, and numbers the headings.
// This runs on its copy of the page: the folded parts go, and each heading gets a plain arrow.
function tidyFolds(doc) {
  for (const d of doc.querySelectorAll('details')) {
    const head = d.querySelector(':scope > summary');
    if (!d.open) for (const n of [...d.childNodes]) if (n !== head) n.remove();
    if (head) { head.style.listStyle = 'none'; head.prepend(d.open ? '\u25be ' : '\u25b8 '); }
  }
}
// Both give {url} or {why}: a picture that failed is always said out loud, never sent as if it were there.
async function takeShot() {
  try {
    const draw = async () => {
      const h2c = await loadShotLib(), target = document.querySelector('main') || document.body, w = target.clientWidth, h = target.scrollHeight;
      return h2c(target, {scale: Math.min(1, 700 / w, 16000 / h, Math.sqrt(12e6 / (w * h))), useCORS: true, imageTimeout: 5000, logging: false, backgroundColor: getComputedStyle(document.body).backgroundColor, ignoreElements: el => el.id === 'bugm', onclone: tidyFolds});
    };
    const cv = await Promise.race([draw(), new Promise((ok, no) => setTimeout(() => no(new Error('it took too long')), 20000))]);
    if (!cv.width || !cv.height || isBlank(cv)) throw new Error('the picture came out blank');
    return {url: fitJpeg(cv, cv.width, cv.height)};
  } catch (e) { return {why: String(e?.message || e || 'unknown').slice(0, 120)}; }
}
async function pickedShot(file) {
  const src = URL.createObjectURL(file);
  try { const im = new Image(); im.src = src; await im.decode(); return {url: fitJpeg(im, im.naturalWidth, im.naturalHeight), picked: true}; }
  catch (e) { return {why: 'that file could not be opened as a picture'}; } finally { URL.revokeObjectURL(src); }
}

let G = {};
export function initBugs(deps) {
  G = deps;
  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
}
const $ = s => document.querySelector(s);
const SEV = {minor: 'Minor / cosmetic', broken: 'Something is broken', blocking: 'Blocking: I can’t do my job'};

function context() {
  const u = G.user(), s = (() => { try { return G.state?.() || {}; } catch (e) { return {stateError: e.message}; } })();
  return {page: location.hash || '#/', theme: document.documentElement.dataset.theme || 'default', role: s.role || (u ? (u.admin ? 'admin' : 'signed-in') : 'visitor'),
    ua: navigator.userAgent.slice(0, 200), viewport: `${innerWidth}x${innerHeight}`, online: navigator.onLine, build: BUILD, errors: errs.slice().join(' | ').slice(0, 1500),
    standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, visible: !document.hidden, lastBackgroundSec: Math.round(lastHidden / 100) / 10};
}
// What the app was doing: role, seat, run, both judges' cards, sync health. Ids only, no driver names.
function snapshot() {
  let s = {}; try { s = G.state?.() || {}; } catch (e) { s = {stateError: e.message}; }
  return JSON.stringify({...s, feeds: feedAges()}).slice(0, 9000);
}
let pendingState = '', pendingLog = [], pendingShot = null;
function openForm() {
  if ($('#bugm')) return;
  const u = G.user(), d = document.createElement('div'); d.id = 'bugm'; d.className = 'bugm';
  d.innerHTML = `<div class="card bugc" role="dialog" aria-modal="true" aria-label="Report a bug"><h2>Report a bug</h2>
  <label class="f">What went wrong?</label><textarea id="bg-msg" rows="4" maxlength="2000" placeholder="What did you do, and what happened?"></textarea>
  <label class="f">What did you expect? <span class="muted">(optional)</span></label><textarea id="bg-exp" rows="2" maxlength="1000"></textarea>
  <label class="f">How bad is it?</label><select id="bg-sev">${Object.entries(SEV).map(([k, v]) => `<option value="${k}" ${k === 'broken' ? 'selected' : ''}>${G.esc(v)}</option>`).join('')}</select>
  <label class="f">Your email <span class="muted">(optional, so we can reply)</span></label><input type="email" id="bg-em" maxlength="120" value="${G.esc(u?.email || '')}">
 <label class="f"><input type="checkbox" id="bg-shot"> Attach a screenshot of the page <span class="muted">(it may show people\u2019s names)</span></label>
  <div id="bg-shotbox" hidden><p class="note" id="bg-shotst" role="status"></p><div class="bugshotbox"><img id="bg-shotimg" class="bugshot" alt="The screenshot that will be sent" hidden></div>
  <label class="f">Or use a picture from your phone</label><input type="file" id="bg-file" accept="image/*"></div>
  <input type="text" id="bg-hp" tabindex="-1" autocomplete="off" class="bghp" aria-hidden="true">
  <p class="note">We automatically include the page you’re on, your device type and any recent error messages. We don’t include your name or registration.</p>
  <div id="bg-st" class="note" hidden></div>
  <div class="row"><button class="btn pri grow" data-bug="send">Send report</button><button class="btn" data-bug="close">Cancel</button></div></div>`;
  // Freeze what the app looked like and was doing at the moment the form opened.
  pendingState = snapshot(); pendingLog = LOG.slice(); pendingShot = null; blog('bug form opened');
  document.body.appendChild(d); $('#bg-msg').focus();
  // The form itself is left out of the picture, so capture can start as soon as the box is ticked.
  $('#bg-shot').onchange = e => { $('#bg-shotbox').hidden = !e.target.checked; $('#bg-file').value = ''; showShot(e.target.checked ? takeShot() : null); };
  $('#bg-file').onchange = e => { if (e.target.files[0]) showShot(pickedShot(e.target.files[0])); };
}
// Shows the picture that will be sent, or says plainly that there isn't one.
async function showShot(p) {
  pendingShot = p; const st = $('#bg-shotst'), im = $('#bg-shotimg'); im.hidden = true; im.removeAttribute('src'); if (!p) return;
  st.textContent = 'Taking the picture\u2026'; const r = await p; if (pendingShot !== p || !st.isConnected) return;   // unticked, replaced or closed meanwhile
  st.textContent = r.url ? 'This picture will be sent:' : `No picture yet: ${r.why}. You can take a screenshot with your phone and choose it below, or send the report without one.`;
  if (r.url) { im.src = r.url; im.hidden = false; }
}
const closeForm = () => $('#bugm')?.remove();
async function send() {
  const msg = $('#bg-msg').value.trim(), st = $('#bg-st'), say = t => { st.hidden = false; st.textContent = t; };
  if ($('#bg-hp').value) return closeForm();                       // a bot filled the hidden field
  if (msg.length < 5) return say('Please describe what went wrong (a few words is fine).');
  const last = Number(localStorage.getItem('sb_bug_ts') || 0);
  if (Date.now() - last < 30000) return say('You just sent a report. Please wait a few seconds before sending another.');
  const u = G.user(), wantShot = $('#bg-shot')?.checked; say(wantShot ? 'Sending with screenshot\u2026' : 'Sending\u2026');
  const got = wantShot ? await (pendingShot || takeShot()) : null, shot = got?.url || '';
  if (wantShot && !shot) say('Sending without a screenshot\u2026');
  const rep = {msg, expected: $('#bg-exp').value.trim(), severity: $('#bg-sev').value, email: $('#bg-em').value.trim(), ctx: {...context(), shot: !got ? 'not asked for' : !shot ? 'failed: ' + got.why : got.picked ? 'chosen by the reporter' : 'captured'}, ts: Date.now(), status: 'new', uid: u?.uid || '',
    build: BUILD, state: pendingState || snapshot(), log: (pendingLog.length ? pendingLog : LOG).join('\n').slice(0, 9000), shot};
  try { await G.db().add('bugs', rep); } catch (e) { return say('Could not send the report: ' + (e.message || e)); }
  try { localStorage.setItem('sb_bug_ts', String(Date.now())); } catch (e) {}
  fetch('/api/bug', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({...rep, shot: shot ? 'attached' : ''})}).catch(() => {});   // optional email to the organizer
  $('#bugm .bugc').innerHTML = `<h2>Thank you!</h2><p>Your report was sent${shot ? ' with the screenshot' : wantShot ? ', but without a screenshot' : ''}. We read every one.</p><button class="btn pri" data-bug="close">Close</button>`;
}
function onClick(e) {
  const t = e.target.closest('[data-bug]'); if (!t) return;
  const a = t.dataset.bug;
  if (a === 'open') openForm(); else if (a === 'close') closeForm(); else if (a === 'send') send();
  else if (a === 'test') testEmail();
  else if (a === 'pushkeys') pushSetup();
  else if (a === 'backups') backups();
  else if (a === 'emails') emailsBox(document.getElementById('bgtest')).catch(x => G.toast('Could not load: ' + (x.message || x)));
  else if (a === 'bknow') backups(true);
  else if (a === 'bkget') bkGet(t.dataset.name);
  else if (a === 'copy') copyReport(t.dataset.id);
  else if (a === 'copyshot') copyShot(t.dataset.id);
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

// ---- backups: nightly copies of all data in the Cloudflare R2 bucket; list, make one now, download ----
async function backups(now = false) {
  const box = document.getElementById('bgtest'); box.hidden = false; box.textContent = now ? 'Backing up (this can take a minute)\u2026' : 'Loading backups\u2026';
  const tok = await G.db().idToken?.();
  try {
    if (now) { const r = await fetch('/api/backups', {method: 'POST', headers: {authorization: 'Bearer ' + tok}}), j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); }
    const r = await fetch('/api/backups', {headers: {authorization: 'Bearer ' + tok}}), j = await r.json();
    if (!r.ok) { box.innerHTML = `<b>Backups aren\u2019t set up yet.</b> ${G.esc(j.error || '')}<br>See \u201cNightly backups\u201d in SETUP.md: a Google service account key (secret GOOGLE_SA_KEY) and an R2 bucket named switchback-backups.`; return; }
    box.innerHTML = `<b>Backups</b> <span class="sub">every night at 2 AM Central, kept 30 days</span> <button class="btn sm" data-bug="bknow">Back up now</button>
      ${(j.backups || []).map(x => `<div class="row"><span class="grow">${G.esc(x.name)} <span class="sub">${x.count} records \u00b7 ${(x.bytes / 1024).toFixed(0)} KB${x.partial ? ' \u00b7 partial' : ''}</span></span><button class="btn sm" data-bug="bkget" data-name="${G.esc(x.name)}">Download</button></div>`).join('') || '<p class="sub">No backups yet.</p>'}`;
  } catch (e) { box.textContent = 'Backups: ' + e.message; }
}
async function bkGet(name) {
  const r = await fetch('/api/backups/' + encodeURIComponent(name), {headers: {authorization: 'Bearer ' + await G.db().idToken()}});
  if (!r.ok) return alert('Download failed (' + r.status + ')');
  const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// ---- phone alerts setup: make the key pair in this browser; nothing secret leaves it except to you ----
async function pushSetup() {
  const box = document.getElementById('bgtest'); box.hidden = false; box.textContent = 'Checking\u2026';
  let key = ''; try { key = (await (await fetch('/api/push/key')).json()).key; } catch (e) {}
  if (key) { box.innerHTML = '\u2713 Phone alerts are set up. Drivers turn them on from the Schedule tab.'; return; }
  const k = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
  const u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const pub = u(await crypto.subtle.exportKey('raw', k.publicKey)), priv = (await crypto.subtle.exportKey('jwk', k.privateKey)).d;
  box.innerHTML = `<b>Phone alerts aren\u2019t set up yet.</b> A new key pair was made in this browser. In Cloudflare: Workers &amp; Pages \u2192 switchback \u2192 Settings \u2192 Variables and Secrets, add:
    <p><b>VAPID_PUBLIC_KEY</b> (type: Text)<br><input readonly style="width:100%" value="${pub}" onclick="this.select()"></p>
    <p><b>VAPID_PRIVATE_KEY</b> (type: Secret)<br><input readonly style="width:100%" value="${priv}" onclick="this.select()"></p>
    <p>Then deploy. Keep the private key secret; if you lose it, make a new pair (drivers then turn alerts on again).</p>`;
}

// ---- admin inbox ----
let LAST = [];
const pretty = s => { try { return JSON.stringify(JSON.parse(s), null, 1); } catch (e) { return String(s); } };
const shotLine = r => r.shot ? 'Screenshot: yes, but it can\u2019t travel inside this text. Use \u201cCopy screenshot\u201d on this report in the Bugs inbox and paste it separately.' : String(r.ctx?.shot || '').startsWith('failed') ? `Screenshot: asked for, but it ${r.ctx.shot}` : '';
// Everything in the report as plain text (the screenshot is copied on its own), ready to paste into a chat with Claude.
export function reportText(r) {
  const c = r.ctx || {};
  return [`Switchback bug report (${SEV[r.severity] || r.severity}) \u2014 ${new Date(r.ts).toISOString()}`,
    `What happened: ${r.msg}`, r.expected ? `Expected: ${r.expected}` : '',
    `Page: ${c.page} · Role: ${c.role} · Theme: ${c.theme} · Build: ${r.build || c.build}`,
    `Device: ${c.ua} · Screen ${c.viewport} · Online ${c.online}${c.standalone ? ' · home-screen app' : ''} · Last time in background: ${c.lastBackgroundSec ?? '?'}s`,
    `Recent errors: ${c.errors || 'none'}`, shotLine(r),
    r.state ? 'App state when reported:\n' + pretty(r.state) : '', r.log ? 'Last actions (oldest first):\n' + r.log : ''].filter(Boolean).join('\n\n');
}
async function copyReport(id) {
  const r = LAST.find(x => x.id === id); if (!r) return;
  const txt = reportText(r);
  try { await navigator.clipboard.writeText(txt); G.toast?.(r.shot ? 'Copied the text. Paste it, then use Copy screenshot for the picture.' : 'Copied. Paste it into your chat with Claude.'); }
  catch (e) { const ta = document.createElement('textarea'); ta.value = txt; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); G.toast?.('Copied.'); }
}
// The picture on its own, for pasting next to the text; where a browser can't copy pictures it is saved instead.
async function copyShot(id) {
  const r = LAST.find(x => x.id === id); if (!r?.shot) return;
  const png = async () => { const im = new Image(); im.src = r.shot; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('no picture')), 'image/png')); };
  try { await navigator.clipboard.write([new ClipboardItem({'image/png': png()})]); G.toast?.('Screenshot copied. Paste it into your chat with Claude.'); }   // Safari needs the copy started inside the tap, so it gets a promise
  catch (e) { const a = document.createElement('a'); a.href = r.shot; a.download = 'bug-screenshot.jpg'; a.click(); G.toast?.('Screenshot saved.'); }
}
export function bugsPage(app, unsubs) {
  const user = G.user(); if (!user?.admin) { location.hash = '#/'; return; }
  app.innerHTML = '<h1>Bug reports</h1><div class="row"><button class="btn sm" data-bug="test">Send test email</button><button class="btn sm" data-bug="pushkeys">Phone alerts setup</button><button class="btn sm" data-bug="backups">Backups</button><button class="btn sm" data-bug="emails">Driver emails</button></div><div id="bgtest" class="note" hidden></div><div class="row"><select id="bgf"><option value="open">New and seen</option><option value="new">New only</option><option value="all">All</option></select></div><div id="bglist"><p class="muted">Loading…</p></div>';
  let rows = [];
  const draw = () => {
    const f = $('#bgf').value, v = rows.filter(r => f === 'all' || (f === 'new' ? r.status === 'new' : r.status !== 'fixed')).sort((a, b) => b.ts - a.ts);
    $('#bglist').innerHTML = v.length ? v.map(r => `<div class="card bugrow ${r.severity}"><div class="row"><b class="grow">${G.esc(SEV[r.severity] || r.severity)}</b><span class="muted">${new Date(r.ts).toLocaleString()}</span></div>
      <p class="rules">${G.esc(r.msg)}</p>${r.expected ? `<p class="muted"><b>Expected:</b> ${G.esc(r.expected)}</p>` : ''}
      <div class="muted">${r.email ? 'From ' + G.esc(r.email) + ' · ' : ''}${G.esc(r.ctx?.role || '')} · <a href="${G.esc(location.pathname + (r.ctx?.page || ''))}">${G.esc(r.ctx?.page || '')}</a></div>
      <details><summary>Technical details</summary><div class="note">Device: ${G.esc(r.ctx?.ua)}<br>Screen: ${G.esc(r.ctx?.viewport)} · Theme: ${G.esc(r.ctx?.theme)} · Build: ${G.esc(r.build || r.ctx?.build)} · Online: ${G.esc(r.ctx?.online)}${r.ctx?.standalone ? ' · Home-screen app' : ''}<br>Recent errors: ${G.esc(r.ctx?.errors || 'none')}</div>
        ${r.state ? `<b>App state when reported</b><pre class="bugpre">${G.esc(pretty(r.state))}</pre>` : ''}
        ${r.log ? `<b>Last actions (oldest first)</b><pre class="bugpre">${G.esc(r.log)}</pre>` : ''}</details>
      ${r.shot ? `<details open><summary>Screenshot</summary><div class="bugshotbox"><img class="bugshot" src="${G.esc(r.shot)}" alt="Screenshot from the report"></div></details>` : shotLine(r) ? `<p class="muted">${G.esc(shotLine(r))}</p>` : ''}
      <div class="row"><select data-bugstatus="${r.id}">${['new', 'seen', 'fixed'].map(s => `<option ${r.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select><button class="btn sm" data-bug="copy" data-id="${r.id}">Copy for Claude</button>${r.shot ? `<button class="btn sm" data-bug="copyshot" data-id="${r.id}">Copy screenshot</button>` : ''}<button class="btn sm warn" data-bug="del" data-id="${r.id}">Delete</button></div></div>`).join('') : '<div class="empty">No reports here.</div>';
  };
  $('#bgf').onchange = draw;
  unsubs.push(G.db().watch('bugs', r => { rows = r; LAST = r; draw(); }));
}
export function watchBugCount(cb) { return G.db().watch('bugs', r => cb(r.filter(x => x.status === 'new').length)); }
