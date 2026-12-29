// Practice events (admins): a copy of an event to try everything on before the real one, opened only by an invite link.
// lib/practice.js has what makes them separate; the Worker's /api/practice starts one over or deletes it.
import {DEMO} from './lib/store.js';
import {ask} from './lib/ask.js';
import {liveOnly, isPractice, practiceOver, practiceDoc, practiceEnd, practicePrize, practiceName, madeUp} from './lib/practice.js';
import {eventDays, regFields, fmtWhen, closeShown, fmtDays, tzOf} from './lib/regwindow.js';
import {pullLinks} from './lib/courselinks.js';
import {dropSponsorPhoto} from './lib/prizephoto.js';
let G = {};
const esc = s => G.esc(s), $ = s => document.querySelector(s), randomCode = () => [...crypto.getRandomValues(new Uint8Array(15))].map(b => b.toString(36).padStart(2, '0')).join('');
export function initPractice(g) { G = g; document.addEventListener('click', onClick); }

// ---------- the list of events ----------
// home.js passes every list of events through here: practice events are kept apart, so nothing else in the app sees them.
let LIST = []; const JOINED = new Map(), watching = new Map();   // event id: did I open its invite link / stop watching
let who = '';
export function takeEvents(cs) { LIST = cs.filter(isPractice); watchJoined(); return liveOnly(cs); }
export function watchJoined() {
  const uid = G.user?.uid || ''; if (uid !== who) { watching.forEach(stop => stop()); watching.clear(); JOINED.clear(); who = uid; }
  if (!uid) return;
  const now = LIST.filter(c => !practiceOver(c)).map(c => c.id);
  [...watching].forEach(([id, stop]) => { if (!now.includes(id)) { stop(); watching.delete(id); JOINED.delete(id); } });
  now.filter(id => !watching.has(id)).forEach(id => { watching.set(id, () => {}); watching.set(id, G.db.watch(`contests/${id}/invited/${uid}`, d => { const was = !!JOINED.get(id); JOINED.set(id, !!d); if (was !== !!d) G.changed(id); })); });
}
// On Home, for admins and the people who joined.
export function practiceHome() {
  const l = LIST.filter(c => G.user?.admin || (JOINED.get(c.id) && !practiceOver(c))); if (!l.length) return '';
  return `<h2>Practice events</h2>${l.map(c => `<a class="card ev" href="#/c/${esc(c.id)}/info"><div class="band"></div><div class="in"><h3>${esc(c.name)} ${practiceOver(c) ? '<span class="pill w">closed</span>' : ''}</h3><div class="sub">${esc(fmtDays(c))}${c.location ? ' \u00b7 ' + esc(c.location) : ''} \u00b7 only you and others with the invite link see this</div></div></a>`).join('')}`;
}

// ---------- on the event's own pages ----------
export function practiceBar(c) {
  const el = $('#prac'); if (!el) return; el.hidden = !isPractice(c); if (el.hidden) return;
  const t = practiceOver(c) ? 'PRACTICE \u00b7 closed \u00b7 this is not the real contest' : 'PRACTICE \u00b7 nothing here counts'; if (el.textContent !== t) el.textContent = t;
}
// What someone sees instead of a page they can't use: registering without the invite link, or anything once it's closed.
export function practiceGate(c, tab, {staff, team, mine}) {
  if (!isPractice(c) || staff) return '';
  if (practiceOver(c)) return `<div class="card"><h3>This practice event is closed</h3><p>Practice stopped so nobody mixes it up with the real contest.</p>${c.practice.of ? `<a class="btn pri" href="#/c/${esc(c.practice.of)}/info">Go to ${esc(c.practice.ofName || 'the real event')}</a>` : ''}</div>`;
  if (tab === 'register' && G.user && !mine && !JOINED.get(c.id)) return `<div class="card"><h3>Practice is by invitation</h3><p>To register, open the invite link the organizer sent you${team ? '' : ', signed in with this account'}.</p></div>`;
  return '';
}

// ---------- the invite link: #/join/{event}/{code} ----------
const KEEP = 'sb_join', HOUR = 36e5;
export async function joinPage(app, cid, code) {
  const say = (h, t, more = '') => { app.innerHTML = `<div class="card"><h2 style="margin-top:0">${h}</h2><p>${t}</p>${more}</div>`; }, here = location.hash;
  const bad = () => { forget(); say('This invite link doesn\u2019t work any more', 'Ask the organizer for the new one.', '<a class="btn" href="#/">Go to Home</a>'); };
  if (!/^[\w-]{1,80}$/.test(cid || '') || !/^\w{16,60}$/.test(code || '')) return bad();
  say('Practice event', 'Opening\u2026');
  let c; try { c = await G.db.get('contests/' + cid); } catch (e) { return location.hash === here && say('No connection', 'Check your signal, then try again.', '<button class="btn pri" data-pr="again">Try again</button>'); }
  if (location.hash !== here) return;
  if (!isPractice(c)) return bad();
  if (practiceOver(c)) { forget(); return say('This practice event is closed', 'Practice stops before the real contest.', c.practice.of ? `<a class="btn pri" href="#/c/${esc(c.practice.of)}/info">Go to ${esc(c.practice.ofName || 'the real event')}</a>` : ''); }
  if (!G.user) {
    // An emailed sign-in link opens a new page without this address, so remember it for a while.
    try { localStorage.setItem(KEEP, JSON.stringify({h: here, at: Date.now()})); } catch (e) {}
    return say(esc(c.name), `You\u2019re invited to a practice run${fmtDays(c) ? ` on <b>${esc(fmtDays(c))}</b>` : ''}. Nothing in it counts. Sign in first, then you can register.`, '<a class="btn pri big" href="#/signin">Sign in to join</a>');
  }
  const uid = G.user.uid;
  try {
    if (!await G.db.get(`contests/${cid}/invited/${uid}`)) await G.db.batch([{path: `contests/${cid}/invited/${uid}`, set: {code, at: Date.now()}}], true);
  } catch (e) { if (location.hash !== here) return; return e?.code === 'permission-denied' ? bad() : say('Couldn\u2019t join yet', 'Check your signal, then try again.', '<button class="btn pri" data-pr="again">Try again</button>'); }
  forget(); JOINED.set(cid, true);
  if (location.hash === here) location.replace(`#/c/${cid}/register`);
}
const forget = () => { try { localStorage.removeItem(KEEP); } catch (e) {} };
// Signed in through an emailed link, which opens on Home: carry on with the invite.
export function resumeJoin() {
  if (!G.user || !['', '#', '#/'].includes(location.hash)) return;
  let k = null; try { k = JSON.parse(localStorage.getItem(KEEP) || 'null'); } catch (e) {} if (!k) return;
  forget(); if (Date.now() - k.at < 2 * HOUR && /^#\/join\/[\w-]+\/\w+$/.test(k.h)) location.replace(k.h);
}

// ---------- making one ----------
export const practiceButton = () => (G.user?.admin ? `<div class="card dupbar"><div><b>Practice first?</b><div class="sub">Makes a copy to try with your crew. Only people with its invite link can register, and nothing in it touches the real event.</div></div><button class="btn" data-pr="new">Make a practice copy\u2026</button></div>` : '');
const addDay = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
function newDialog() {
  const c = G.ST.c; if (!c || $('#prm')) return; const real = eventDays(c).start, today = new Intl.DateTimeFormat('en-CA', {timeZone: tzOf(c)}).format(G.now()), max = real > today ? addDay(real, -1) : '';
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'prm';
  ov.innerHTML = `<div class="modalbox" role="dialog" aria-modal="true" aria-label="Make a practice copy" style="max-width:520px"><h2 style="margin-top:0">Make a practice copy</h2>
    <p class="sub">Copies the saved setup of <b>${esc(c.name)}</b>: classes, courses and gates, scoring, registration form and prizes. Registrations and scores aren\u2019t copied, and neither are the 3D course links.</p>
    <label class="f" for="pr_name">Name</label><input type="text" id="pr_name" maxlength="90" value="${esc(practiceName(c.name))}">
    <label class="f" for="pr_day">Practice day</label><input type="date" id="pr_day" min="${today}" ${max ? `max="${max}"` : ''}>
    <p class="sub">People can register as soon as they have the link. ${max ? `It closes by itself before the real contest on ${esc(fmtDays({start: real}))}, and` : 'It closes a week after the practice day, and'} is deleted 30 days after that.</p>
    <div id="pr_msg" role="alert"></div>
    <div class="row" style="margin-top:12px"><button class="btn pri" data-pr="make">Make the practice copy</button><button class="btn" data-pr="x">Cancel</button></div></div>`;
  document.body.appendChild(ov); setTimeout(() => $('#pr_day')?.focus(), 50);
}
async function make(btn) {
  const c = G.ST.c, from = G.ST.cid, msg = $('#pr_msg'), bad = t => { msg.innerHTML = `<div class="note">${esc(t)}</div>`; btn.disabled = false; };
  const name = $('#pr_name').value.trim(), day = $('#pr_day').value, real = eventDays(c).start, today = $('#pr_day').min;
  if (!day) return bad('Pick the practice day.');
  if (day < today) return bad('That day is already over.');
  if (real > today && day >= real) return bad(`Pick a day before the real contest (${fmtDays({start: real})}).`);
  btn.disabled = true; msg.innerHTML = '<p class="muted">Copying\u2026</p>';
  const doc = practiceDoc({...c, courses: pullLinks(c.courses).courses}, {name, day, of: from, uid: G.user.uid}); Object.assign(doc, regFields(doc), {regOpen: true});
  const id = 'practice-' + G.uid8(), at = `contests/${id}/`;
  try {
    const src = `contests/${from}/`, [prizes, costs, commons] = await Promise.all(['prizes', 'prizeCosts', 'commonPrizes'].map(k => G.db.list(src + k)));
    await G.db.batch([{path: 'contests/' + id, set: JSON.parse(JSON.stringify(doc))}], true);
    await G.db.batch([{path: at + 'private/invite', set: {code: randomCode(), at: Date.now()}}, {path: at + 'private/judging', set: {pin: String(1000 + crypto.getRandomValues(new Uint32Array(1))[0] % 9000)}}], true);
    for (const p of prizes) await G.db.batch([{path: at + 'prizes/' + p.id, set: {...practicePrize(dropSponsorPhoto(p)), ts: Date.now()}}], true);
    const rest = [...costs.map(({id: x, ...d}) => ({path: `${at}prizeCosts/${x}`, set: d}))]; if (rest.length) await G.db.batch(rest, true);
    for (const g of commons) await G.db.batch([{path: at + 'commonPrizes/' + g.id, set: practicePrize(g)}], true);
  } catch (e) { return bad('Couldn\u2019t finish the copy: ' + (e.message || e) + '. If a practice event shows on Home, delete it and try again.'); }
  $('#prm')?.remove(); G.toast('Practice copy made. Send the invite link to your crew.'); location.hash = `#/c/${id}/setup`;
}

// ---------- looking after one: the card at the top of its Setup ----------
const linkOf = (cid, code) => `${location.origin}${location.pathname}#/join/${cid}/${code}`;
export function practiceCard(c) {
  setTimeout(fillCard, 0);
  const end = Number(c.practice.end) || 0;
  return `<div class="card praccard" id="prcard"><h3>Practice event</h3><p class="sub">Copied from <a href="#/c/${esc(c.practice.of)}/info">${esc(c.practice.ofName || 'the real event')}</a>. ${practiceOver(c) ? 'It has closed' : `It closes ${esc(fmtWhen(closeShown(end, tzOf(c)), tzOf(c)))}`} and is deleted ${esc(fmtDays({start: new Date(c.practice.del).toISOString().slice(0, 10)}))}.</p>
    ${G.user?.admin ? `<label class="f" for="pr_link">Invite link <span class="muted">(anyone with it can register)</span></label><div class="row"><input type="text" id="pr_link" class="grow" readonly value="Loading\u2026"><button class="btn pri" data-pr="copy">Copy</button></div>
    <p class="sub" id="pr_info"></p>
    <div class="row wrap"><button class="btn sm" data-pr="relink">Replace the link\u2026</button><button class="btn sm" data-pr="people">Add made-up drivers\u2026</button><button class="btn sm warn" data-pr="reset">Start over\u2026</button></div>` : ''}</div>`;
}
async function fillCard() {
  const cid = G.ST.cid; if (!G.user?.admin || !$('#pr_link')) return;
  const [inv, pin, n] = await Promise.all([G.db.get(`contests/${cid}/private/invite`).catch(() => null), G.db.get(`contests/${cid}/private/judging`).catch(() => null), G.db.list(`contests/${cid}/invited`).then(l => l.length, () => 0)]);
  const el = $('#pr_link'); if (!el || G.ST.cid !== cid) return;
  el.value = inv?.code ? linkOf(cid, inv.code) : 'No link yet. Tap Replace the link.';
  $('#pr_info').innerHTML = `${n === 1 ? '1 person has' : n + ' people have'} joined.${pin?.pin ? ` Judge PIN for practice: <b>${esc(pin.pin)}</b>.` : ''}`;
}
async function relink() {
  const cid = G.ST.cid; if (await ask({title: 'Replace the invite link?', message: 'The old link stops working. People who already joined stay in.', ok: 'Replace it', input: false}) === null) return;
  await G.db.batch([{path: `contests/${cid}/private/invite`, set: {code: randomCode(), at: Date.now()}}], true); await fillCard(); G.toast('New link ready. Copy it and send it out.');
}
function peopleDialog() {
  if ($('#prm')) return; const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'prm';
  ov.innerHTML = `<div class="modalbox" role="dialog" aria-modal="true" aria-label="Add made-up drivers" style="max-width:420px"><h3 style="margin-top:0">Add made-up drivers</h3>
    <label class="f" for="pr_n">How many</label><select id="pr_n">${[4, 8, 12, 20, 30].map(n => `<option ${n === 12 ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <label class="tick"><input type="checkbox" id="pr_ready" checked> Already checked in, so they go straight onto the schedule</label>
    <p class="sub">They\u2019re spread over your classes and some bring a youth driver. They get no emails or alerts. Start over removes them.</p>
    <div class="row" style="margin-top:12px"><button class="btn pri" data-pr="fill">Add them</button><button class="btn" data-pr="x">Cancel</button></div></div>`;
  document.body.appendChild(ov);
}
async function fill(btn) {
  const {cid, c, entries} = G.ST, n = Number($('#pr_n').value), ready = $('#pr_ready').checked; btn.disabled = true;
  const list = madeUp(n, c.classes, {from: (entries || []).filter(e => e.madeUp).length, id: () => 'walk-' + (Math.random().toString(36).slice(2, 10) + 'aaaaaaaa').slice(0, 8), now: G.now()});
  if (!list.length) { $('#prm')?.remove(); return G.toast('Add a class first.'); }
  const ops = list.flatMap(({id, entry}, i) => { const e = {...entry, present: ready};
    return [{path: `contests/${cid}/entries/${id}`, set: e}, ...(ready ? G.slotsFor({...e, id}).map(s => ({path: `contests/${cid}/runs/${s.id}`, set: {...G.baseRun({...e, id}, s), seq: Date.now() + i * 10 + s.i, tech: true, paid: true}})) : [])]; });
  try { for (let i = 0; i < ops.length; i += 400) await G.db.batch(ops.slice(i, i + 400), true); } catch (e) { btn.disabled = false; return G.toast('Couldn\u2019t add them: ' + e.message); }
  $('#prm')?.remove(); G.toast(`${n} made-up drivers added${ready ? ' and checked in' : ''}.`);
}
// The Worker clears or deletes everything at once, including parts no screen may delete (score history).
export async function practiceJob(cid, action) {
  if (DEMO) throw new Error('not available in demo mode');
  const r = await fetch('/api/practice', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid, action, idToken: await G.db.idToken()})}), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'the server said ' + r.status); return j;
}
async function startOver(btn) {
  const cid = G.ST.cid; if (await ask({title: 'Start this practice over?', message: 'Removes every registration, run, score and result from this practice event. The setup, judges, invite link and people who joined stay. Do it when nobody is judging.', ok: 'Start over', danger: true, input: false}) === null) return;
  btn.disabled = true; G.toast('Clearing\u2026', null, 30000);
  try { await practiceJob(cid, 'reset'); G.toast('Cleared. This practice event is ready to go again.'); } catch (e) { G.toast('Couldn\u2019t start over: ' + e.message, null, 10000); }
  btn.disabled = false;
}
function onClick(e) {
  const t = e.target.closest?.('[data-pr]'); if (!t) return; const a = t.dataset.pr, oops = x => { t.disabled = false; G.toast('That didn\u2019t work: ' + (x.message || x)); };
  if (a === 'new') newDialog(); else if (a === 'x') $('#prm')?.remove(); else if (a === 'make') make(t).catch(oops); else if (a === 'again') G.route();
  else if (a === 'copy') { const el = $('#pr_link'); if (/^http/.test(el.value)) navigator.clipboard.writeText(el.value).then(() => G.toast('Invite link copied.'), () => { el.focus(); el.select(); G.toast('Select and copy the link.'); }); }
  else if (a === 'relink') relink().catch(oops); else if (a === 'people') peopleDialog(); else if (a === 'fill') fill(t).catch(oops); else if (a === 'reset') startOver(t).catch(oops);
}
