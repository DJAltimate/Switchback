// Rivals (#/me/rivals): ask a driver you've raced, and follow the head-to-head once they accept. See lib/rivals.js.
import {MAX_RIVALS, rivalId, faced, record, rivalLists} from './lib/rivals.js';
import {saidMinor} from './lib/drivercard.js';
import {enteredEvents, showHTML, oneAtATime} from './myevents.js';
let G = {}, S = null, KEEP = null, busy = false;   // S = the page: {uid, app, head, people, docs, minor, missed, adult}; KEEP = the last one shown, to open with next time

export function initRivals(deps) { G = deps; document.addEventListener('click', click); document.addEventListener('change', e => { if (S && e.target.id === 'rv_adult') S.adult = e.target.checked; }); }
const esc = s => G.esc(s), ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
const docsOf = async uid => (await Promise.all(['from', 'to'].map(f => G.db().listWhere('rivals', f, uid)))).flat();
const minorOf = events => saidMinor(events.map(e => e.entry).filter(Boolean));   // newest event first

export async function rivalsPage(app, unsubs, head) {
  const uid = G.user().uid; let live = true; unsubs.push(() => { live = false; S = null; });
  S = KEEP?.uid === uid ? {...KEEP, app, head, adult: false} : null;
  if (S) draw(); else app.innerHTML = head + '<p class="muted">Loading\u2026</p>';
  const go = oneAtATime(async () => {
    if (!live || busy || !G.contestsReady()) return;
    const was = S?.docs; let events, docs; try { [events, docs] = await Promise.all([enteredEvents(uid), docsOf(uid)]); } catch (e) { if (live && !S) app.innerHTML = head + '<div class="card"><p>Your rivals didn\u2019t load. Check your connection and open this page again.</p></div>'; return; }
    if (!live || busy) return;
    if (S && S.docs !== was) docs = S.docs;   // they answered somebody while this was loading
    S = {uid, app, head, docs, people: faced(events, uid), minor: minorOf(events), missed: events.missed, adult: S?.adult}; draw(false);
  });
  let t = null; const soon = () => { clearTimeout(t); t = setTimeout(go, 200); }; unsubs.push(G.onContests(soon), () => clearTimeout(t));
  await go();
}
// For My garage: a line when somebody they've raced is asking.
export async function rivalNote(uid, events) {
  if (minorOf(events)) return ''; const n = rivalLists(await docsOf(uid), uid, faced(events, uid)).asks;
  return n.length ? `<div class="note"><b>${n.map(p => esc(p.name)).join(', ')}</b> want${n.length === 1 ? 's' : ''} to be your rival. <a href="#/me/rivals">Answer</a></div>` : '';
}

const score = p => { const r = record(p.meets), a = r.won, b = r.lost, tie = r.tied ? `, ${r.tied} tied` : '';
  return {big: `${a}\u2013${b}`, line: (a === b ? `You\u2019re even with ${esc(p.name)}` : a > b ? `You lead ${esc(p.name)}` : `${esc(p.name)} leads you`) + tie + (Math.abs(r.streak) > 1 ? `. ${r.streak > 0 ? 'You have' : 'They have'} won the last ${Math.abs(r.streak)}` : '') + '.'}; };
const meetRow = m => `<div class="ms-line"><span>${esc(m.event)}<span class="sub rv-c">${esc(m.cls)}</span></span><span class="rv-p"><b>${ord(m.me.place)}</b> to ${ord(m.them.place)}<span class="sub rv-c">${m.me.place === m.them.place ? 'tied' : m.me.place < m.them.place ? 'you won' : 'they won'}</span></span></div>`;
const btn = (act, uid, label, cls = '') => `<button class="btn sm ${cls}" data-rv="${act}" data-u="${esc(uid)}">${label}</button>`;
const times = p => `raced ${p.meets.length} time${p.meets.length === 1 ? '' : 's'}`;
function draw(force = true) {
  if (!S) return; KEEP = S; const {app, head, uid, people, docs} = S, L = rivalLists(docs, uid, people);
  if (S.minor) { showHTML(app, `${head}<div class="card"><p><b>Rivals are for drivers 18 and older.</b></p><p class="sub">Your last registration says you\u2019re 17 or younger.</p></div>${L.on.length + L.sent.length ? '<div class="card"><p>You still have rivals from before.</p><button class="btn" data-rv="endall">Stop all of them</button></div>' : ''}`, force); return; }
  const rival = p => { const s = score(p), m = [...p.meets].reverse(); return `<div class="card"><div class="row ms-head"><span class="ms-big">${s.big}</span><span class="grow">${s.line}</span></div>
    ${m.slice(0, 3).map(meetRow).join('')}${m.length > 3 ? `<details><summary>All ${m.length} meetings</summary>${m.slice(3).map(meetRow).join('')}</details>` : ''}<div class="row">${btn('end', p.uid, 'Stop')}</div></div>`; };
  const adult = L.asks.length || (L.open.length && L.count < MAX_RIVALS) ? `<label class="dc-o"><input type="checkbox" id="rv_adult" ${S.adult ? 'checked' : ''}><span>I\u2019m 18 or older.</span></label>` : '';
  showHTML(app, `${head}<p class="sub">Pick a driver you\u2019ve raced and follow who\u2019s ahead. It starts when they accept, and either of you can stop it. You both see only your places in classes you both ran, which are already in the published results. Rivals can\u2019t judge each other, so when one of you judges an event, its organizers can see that you\u2019re rivals.</p>
    ${S.missed ? '<p class="note">Some events didn\u2019t load, so a meeting may be missing here.</p>' : ''}${adult}
    ${L.asks.map(p => `<div class="card"><p><b>${esc(p.name)}</b> wants to be your rival. <span class="sub">You\u2019ve ${times(p)}.</span></p><div class="row">${btn('yes', p.uid, 'Accept', 'pri')}${btn('no', p.uid, 'No thanks')}</div></div>`).join('')}
    ${L.on.map(rival).join('')}
    ${L.sent.length ? `<h2>Waiting for an answer</h2>${L.sent.map(p => `<div class="card row"><span class="grow"><b>${esc(p.name)}</b></span>${btn('end', p.uid, 'Cancel')}</div>`).join('')}` : ''}
    <h2>Drivers you\u2019ve raced</h2>${L.count >= MAX_RIVALS ? `<p class="muted">You can have ${MAX_RIVALS} rivals at a time.</p>` : L.open.length ? `<div class="card rv-l">${L.open.slice(0, 30).map(p => `<div class="row"><span class="grow"><b>${esc(p.name)}</b><span class="sub rv-c">${times(p)}</span></span>${btn('ask', p.uid, 'Ask')}</div>`).join('')}</div>`
      : `<p class="muted">${people.length ? 'Nobody else to ask right now.' : 'Drivers show up here once a class you both ran is final.'}</p>`}`, force);
}

async function click(e) {
  const t = e.target.closest?.('[data-rv]'); if (!t || !S || busy) return;
  const X = S, {uid} = X, a = t.dataset.rv, u = t.dataset.u, db = G.db(), docs = X.docs.filter(r => (r.from === u || r.to === u) && (r.from === uid || r.to === uid)), p = X.people.find(x => x.uid === u);
  if ((a === 'ask' || a === 'yes') && !X.adult) return G.toast('Tick the box first: rivals are for drivers 18 and older.');
  if (a === 'yes' && rivalLists(X.docs, uid, X.people).count >= MAX_RIVALS) return G.toast(`You can have ${MAX_RIVALS} rivals at a time. Stop one first.`);
  if (a === 'end' && docs.some(r => r.status === 'on') && !confirm(`Stop being rivals with ${p?.name || 'this driver'}? It ends for both of you.`)) return;
  busy = true; t.disabled = true;
  const drop = async l => { for (const r of l) await db.delNow('rivals/' + r.id); };
  try {
    if (a === 'ask') { await drop(docs.filter(r => r.to === uid)); await db.set('rivals/' + rivalId(uid, u), {from: uid, to: u, status: 'asked', at: Date.now()}, false); G.toast(`Asked ${p.name}. They\u2019ll see it in My garage.`); }
    else if (a === 'yes' || a === 'no') { const r = docs.find(x => x.to === uid && x.status === 'asked'); if (r) await db.set('rivals/' + r.id, {status: a === 'yes' ? 'on' : 'declined'}); }
    else await drop(a === 'endall' ? X.docs.filter(r => r.status === 'on' || (r.status === 'asked' && r.from === uid)) : docs.filter(r => r.status !== 'declined'));
  } catch (x) { G.toast('Couldn\u2019t save: ' + (x?.message || x)); }
  try { X.docs = await docsOf(uid); } catch (x) {}
  busy = false; if (S === X) draw();
}
