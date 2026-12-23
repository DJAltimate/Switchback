// A truck's share card: its page in My garage (#/me/share/{carId}), the public page behind its link (#/t/{id}), and a picture.
// profiles/{uid}/private/truckCards = {cards: {[carId]: {id, by}}} (only the owner reads it; id '' = off, by = show my name);
// truckCards/{id} = what lib/truckcard.js puts on it. Turning a card off, removing the truck or giving it away deletes that document.
import {okId, newId, cardName, saidMinor} from './lib/drivercard.js';
import {truckDoc, truckLine, wrapLines} from './lib/truckcard.js';
import {photoOf, shareUrl, shareBlob, image, sheet} from './drivercard.js';
import {enteredEvents} from './myevents.js';
let G = {}, S = null, busy = false; const gone = new Set();   // S = the page that is open: {uid, car, prof, set, cards, adult, minor, entries}
export function initTruckCard(deps) { G = deps; document.addEventListener('click', click); document.addEventListener('change', change); }
const esc = s => G.esc(s), setPath = uid => `profiles/${uid}/private/truckCards`, pubPath = id => 'truckCards/' + id;
const linkOf = id => `${location.origin}${location.pathname}#/t/${id}`;
const nameOf = prof => { const [first, ...rest] = (G.user()?.name || '').split(' '); return cardName(prof?.first || first, prof?.last || rest.join(' ')); };
const docOf = (uid, car, prof, set) => truckDoc({uid, car, by: set.by === false ? '' : nameOf(prof)});
const keep = (uid, carId, set) => G.db().set(setPath(uid), {cards: {[carId]: set}});

// The truck was changed: bring its public card up to date. True when it has one.
export async function syncTruckCard(uid, car) {
  const set = (await G.db().get(setPath(uid)))?.cards?.[car.id]; if (!okId(set?.id)) return false;
  const prof = set.by === false ? null : await G.db().get(`profiles/${uid}`); if (G.user()?.uid !== uid || gone.has(set.id)) return false;
  await G.db().set(pubPath(set.id), docOf(uid, car, prof, set), false); return true;
}
// Take a truck's card down. The public copy goes first: if that fails, the settings still say it's on.
export async function dropTruckCard(uid, carId) {
  const set = (await G.db().get(setPath(uid)))?.cards?.[carId]; if (!okId(set?.id)) return;
  gone.add(set.id); try { await G.db().delNow(pubPath(set.id)); } catch (e) { gone.delete(set.id); throw e; }
  await keep(uid, carId, {...set, id: ''});
}
// The last registration says they're 17 or younger: no public cards. entries: newest first.
export async function minorCheck(uid, entries) {
  if (!saidMinor(entries)) return;
  const cards = (await G.db().get(setPath(uid)))?.cards || {}; for (const id of Object.keys(cards)) await dropTruckCard(uid, id);
}

// ---- what other people see ----
export function truckHTML(d) {
  const photo = photoOf(d), line = truckLine(d);
  return `<div class="card dcard tcard">${photo ? `<img class="tc-p" src="${esc(photo)}" alt="Photo of ${esc(d.name)}">` : ''}<div class="kicker">Truck card</div>
    <h2>${d.number ? `<span class="carnum">#${esc(d.number)}</span> ` : ''}${esc(d.name)}</h2>${line ? `<p class="tc-l">${esc(line)}</p>` : ''}
    ${d.notes ? `<h3>The build</h3><p class="tc-n">${esc(d.notes)}</p>` : ''}${d.by ? `<p class="sub">Built and driven by ${esc(d.by)}</p>` : ''}</div>`;
}
export async function publicTruck(app, id, unsubs) {
  let live = true, d = null, err = false; unsubs.push(() => { live = false; });
  app.innerHTML = G.sk(2);
  try { d = okId(id) ? await G.db().get(pubPath(id)) : null; } catch (e) { err = true; }
  if (!live) return;
  app.innerHTML = d ? truckHTML(d) + '<p><a class="btn" href="#/me">Share a truck from my garage</a> <a class="btn" href="#/">See events</a></p>'
    : `<div class="card"><h1>${err ? 'Couldn\u2019t load this truck' : 'This truck card isn\u2019t available'}</h1><p>${err ? 'Check your connection and try again.' : 'The driver may have stopped sharing it, or the link is incomplete.'}</p><a class="btn" href="#/">See events</a></div>`;
}

// ---- #/me/share/{carId} ----
const HEAD = '<p class="sub"><a href="#/me">\u2039 My garage</a></p><h1>Share this truck</h1>';
export async function truckCardPage(app, carId, unsubs) {
  const uid = G.user().uid; let live = true; unsubs.push(() => { live = false; S = null; });
  app.innerHTML = HEAD + G.sk(2);
  let car, prof, all; try { [car, prof, all] = await Promise.all([G.db().get(`profiles/${uid}/cars/${carId}`), G.db().get(`profiles/${uid}`), G.db().get(setPath(uid))]); }
  catch (e) { if (live) app.innerHTML = HEAD + '<div class="card"><p>This truck didn\u2019t load. Check your connection and open this page again.</p></div>'; return; }
  if (!live) return;
  if (!car) { app.innerHTML = HEAD + '<div class="card"><p>This truck isn\u2019t in your garage.</p></div>'; return; }
  const cards = all?.cards || {}, X = S = {app, uid, car, prof, set: {by: true, id: '', ...cards[carId]}, adult: false, minor: false, other: Object.entries(cards).some(([k, c]) => k !== carId && okId(c?.id))};
  draw();
  if (okId(X.set.id)) syncTruckCard(uid, car).catch(() => {});
  // What they said about their age when they registered; turning a card on waits for this.
  X.entries = new Promise(ok => { if (G.contestsReady()) return ok(); const off = G.onContests(() => { off(); ok(); }); unsubs.push(off); }).then(() => enteredEvents(uid));
  X.entries.then(async l => { if (l.missed || !saidMinor(l.map(e => e.entry))) return; X.minor = true; if (S === X) draw(); await minorCheck(uid, l.map(e => e.entry)); X.set = {...X.set, id: ''}; if (S === X) draw(); }).catch(() => {});
}
function draw() {
  const {app, uid, car, prof, set, minor, other} = S, on = okId(set.id);
  if (minor) { app.innerHTML = HEAD + '<div class="card"><p><b>Truck cards are for drivers 18 and older.</b></p><p class="sub">Your last registration says you\u2019re 17 or younger. Your garage stays private to you.</p></div>'; return; }
  const missing = [!photoOf(car) && 'photo', !car.notes && 'build details'].filter(Boolean).join(' or ');
  app.innerHTML = `${HEAD}<div class="card"><p>${on ? '<span class="pill">On</span> Anyone with the link can see the card below. When you edit this truck, the card changes too.' : 'A card other drivers can open to see this truck, its photo and your build details. <b>It\u2019s off:</b> nobody can see it until you turn it on.'}</p>
    ${missing ? `<p class="note">This truck has no ${missing} yet. Use Edit in <a href="#/me">My garage</a> to add that, so there is more to share.</p>` : ''}
    <label class="dc-o"><input type="checkbox" data-tc="by" ${set.by === false ? '' : 'checked'}><span><b>Show my name</b><span class="sub">As ${esc(nameOf(prof))}</span></span></label>
    <p class="sub">Only what you see below is shared. Check the name, photo and build details for anything private, such as a youth driver\u2019s name. Your results, setup log and email are never on it.</p>
    ${on ? '<div class="row wrap"><button class="btn pri" data-tcb="link">Share link</button><button class="btn" data-tcb="pic">Share picture</button><button class="btn" data-tcb="off">Stop sharing</button></div><p class="sub">Stopping deletes the card, and the link stops working for good. Pictures you already sent stay with whoever has them.</p>'
      : `${other ? '' : `<label class="dc-o"><input type="checkbox" id="tc_adult" data-tc="adult" ${S.adult ? 'checked' : ''}><span>I\u2019m 18 or older, and I want this card to be public to anyone with the link.</span></label>`}<p><button class="btn pri" data-tcb="on">Turn on this card</button></p>`}</div>
    <h2>${on ? 'The card' : 'Preview'}</h2>${truckHTML(docOf(uid, car, prof, set))}`;
}
const oops = e => G.toast('Couldn\u2019t save: ' + (e?.message || e));
async function change(e) {
  const t = e.target.closest?.('[data-tc]'); if (!t || !S) return;
  if (t.dataset.tc === 'adult') { S.adult = t.checked; return; }
  if (busy) { t.checked = !t.checked; return; }
  const X = S, was = X.set; X.set = {...was, by: t.checked}; draw(); document.querySelector('[data-tc=by]')?.focus({preventScroll: true});
  busy = true;
  // The public copy first, so a name that was switched off is gone before the settings say so.
  try { if (okId(X.set.id)) await G.db().set(pubPath(X.set.id), docOf(X.uid, X.car, X.prof, X.set), false); await keep(X.uid, X.car.id, X.set); }
  catch (x) { X.set = was; if (S === X) draw(); oops(x); }
  busy = false;
}
async function click(e) {
  const t = e.target.closest?.('[data-tcb]'); if (!t || !S || busy) return;
  const a = t.dataset.tcb, X = S, title = `${X.car.name}: truck card`;
  if (a === 'link') return shareUrl(linkOf(X.set.id), title, 'This truck\u2019s link');
  if (a === 'pic') { await document.fonts?.ready; return shareBlob(await truckPicture(docOf(X.uid, X.car, X.prof, X.set)), 'truck-card.png', title); }
  if (a === 'on' && !X.adult && !X.other) return G.toast('Tick the box first: cards are for drivers 18 and older.');
  if (a === 'off' && !confirm('Stop sharing this truck? Its link stops working for good.')) return;
  busy = true; t.disabled = true;
  try {
    if (a === 'off') { await dropTruckCard(X.uid, X.car.id); X.set = {...X.set, id: ''}; X.adult = false; G.toast('This truck is private again.'); }
    else {
      const l = await Promise.race([X.entries, new Promise((_, no) => setTimeout(() => no(new Error('your events are taking a while. Try again in a moment')), 15000))]);
      if (l.missed) throw new Error('some events didn\u2019t load. Try again in a moment');
      if (!X.minor && !saidMinor(l.map(x => x.entry))) {
        const set = {...X.set, id: newId()}; await keep(X.uid, X.car.id, set);
        try { await G.db().set(pubPath(set.id), docOf(X.uid, X.car, X.prof, set), false); } catch (x) { await keep(X.uid, X.car.id, {...set, id: ''}).catch(() => {}); throw x; }
        X.set = set; G.toast('This truck\u2019s card is on. Share the link with whoever you like.');
      }
    }
  } catch (x) { oops(x); }
  busy = false; if (S === X) draw();
}

// ---- the picture ----
// 1080 wide; as tall as the photo and build details need, up to 1920 (a phone screen), then the words get smaller.
const MAXH = 1920, NOTE = "500 SIZEpx system-ui, sans-serif";
export async function truckPicture(d) {
  const W = 1080, pic = photoOf(d) && await image(photoOf(d)), mark = await image('icon-192.png'), m = document.createElement('canvas').getContext('2d');
  const ph = pic ? Math.round(Math.min(900, Math.max(480, 920 * pic.height / pic.width))) : 0, line = truckLine(d), top = 190 + (ph ? ph + 40 : 0) + 100 + (line ? 56 : 0), foot = d.by ? 170 : 120;
  let size = 36, lines = [], lh = 0, room = MAXH - top - foot - 100;
  if (d.notes) for (;; size -= 2) { m.font = NOTE.replace('SIZE', size); lines = wrapLines(d.notes, 856, s => m.measureText(s).width); lh = Math.round(size * 1.35); if (lines.length * lh <= room || size <= 24) break; }
  const fit = Math.floor(room / (lh || 1)); if (lines.length > fit) { lines = lines.slice(0, fit); lines[fit - 1] += '\u2026'; }
  const noteH = lines.length ? lines.length * lh + 60 : 0, H = Math.max(ph ? 1350 : 1080, top + (noteH ? noteH + 40 : 0) + foot);
  const {cv, g, head, text, box} = sheet(W, H);
  if (mark) g.drawImage(mark, 80, 66, 84, 84); text('SWITCHBACK TRUCK CARD', 184, 122, 34, {a: .75});
  let y = 190;
  if (pic) { const k = Math.max(920 / pic.width, ph / pic.height); g.save(); g.beginPath(); g.roundRect(80, y, 920, ph, 24); g.clip(); g.drawImage(pic, 80 + (920 - pic.width * k) / 2, y + (ph - pic.height * k) / 2, pic.width * k, pic.height * k); g.restore(); y += ph + 40; }
  y += 70; text(`${d.number ? '#' + d.number + ' ' : ''}${d.name}`, 80, y, 88, {w: 800, font: head}); y += 30;
  if (line) { y += 26; text(line, 80, y, 36, {w: 600, a: .8}); y += 30; }
  if (lines.length) { box(80, y, 920, noteH); lines.forEach((l, i) => text(l, 112, y + 30 + lh * (i + .75), size, {w: 500, max: 900})); }
  if (d.by) text(`Built and driven by ${d.by}`, 80, H - 112, 34, {w: 600});
  text(location.host, W / 2, H - 52, 32, {w: 600, align: 'center', a: .65});
  return new Promise(ok => cv.toBlob(ok, 'image/png'));
}
