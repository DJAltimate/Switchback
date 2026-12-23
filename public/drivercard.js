// The driver card: its settings in My garage (#/me/card), the public page behind its link (#/d/{id}), and a picture to share.
// profiles/{uid}/private/card = {on, id, show: {stats, badges, trophies, truck}, carId} (only the owner can read it);
// driverCards/{id} = what lib/drivercard.js puts on it. Turning the card off deletes that document, so the link stops working.
import {PARTS, okId, newId, cardName, saidMinor, cardDoc, fieldText} from './lib/drivercard.js';
import {stable} from './lib/driverstats.js';
import {announced} from './lib/awards.js';
import {ownStats} from './mystats.js';
import {showHTML, oneAtATime} from './myevents.js';
let G = {}, S = null, KEEP = null, busy = false, freshAt = {}; const gone = new Set();   // S = the settings page: {uid, set, src, cars, prof, pub}; KEEP = the last one shown, to open with next time

export function initDriverCard(deps) { G = deps; document.addEventListener('click', click); document.addEventListener('change', change); }
const esc = s => G.esc(s), setPath = uid => `profiles/${uid}/private/card`;
const linkOf = id => `${location.origin}${location.pathname}#/d/${id}`;
const START = {on: false, id: '', show: {stats: true, badges: true, trophies: true, truck: false}, carId: ''};

const awardsOf = uid => G.seasons().flatMap(se => announced(se).filter(a => a.winners.some(w => w.driver === uid + '#self')).map(a => ({name: a.name, season: se.name})));
const build = (uid, set, src, cars, prof) => cardDoc({uid, name: cardName(prof?.first || (G.user()?.name || '').split(' ')[0], prof?.last || (G.user()?.name || '').split(' ').slice(1).join(' ')), show: set.show, lines: src.lines, badges: src.badges, titles: src.titles, awards: awardsOf(uid), shine: src.shine,
  truck: cars.find(c => c.id === set.carId) || null});
const load = async uid => { const db = G.db(), [src, cars, prof] = await Promise.all([ownStats(uid), db.list(`profiles/${uid}/cars`), db.get(`profiles/${uid}`)]); return {src, cars, prof}; };

// Someone with a card visited their stats: bring it up to date (at most every 10 minutes). A registration that says
// they're 17 or younger takes the card down.
export async function refreshCard(uid) {
  if (Date.now() - (freshAt[uid] || 0) < 600e3) return; freshAt[uid] = Date.now();
  const set = await G.db().get(setPath(uid)); if (!set?.on || !okId(set.id)) return;
  const {src, cars, prof} = await load(uid); if (src.missed || G.user()?.uid !== uid) return;
  if (saidMinor(src.entries)) return takeDown(uid, set);
  const pub = await G.db().get('driverCards/' + set.id), doc = build(uid, set, src, cars, prof), {id, ...had} = pub || {};
  const now = await G.db().get(setPath(uid)); if (!now?.on || now.id !== set.id || stable(now) !== stable(set)) return;   // changed while this was loading
  if (stable(had) !== stable(doc) && !busy && !gone.has(set.id)) await G.db().setQuiet('driverCards/' + set.id, doc, false);
}
// The public copy goes first: if that fails, the settings still say it's on.
async function takeDown(uid, set) { gone.add(set.id); if (okId(set.id)) await G.db().delNow('driverCards/' + set.id); await G.db().set(setPath(uid), {...set, on: false, id: ''}, false); }

// ---- what other people see ----
const tile = (v, l) => `<div class="ms-tile"><b>${v}</b><span>${l}</span></div>`, num = n => Math.max(0, Math.round(Number(n) || 0));
export const photoOf = t => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(t?.photo || '') ? t.photo : '';
export function cardHTML(d) {
  const s = d.stats, t = d.truck, st = s && {events: num(s.events), runs: num(s.runs), wins: num(s.wins), podiums: num(s.podiums), beat: num(s.beat), others: num(s.others)};
  return `<div class="card dcard"><div class="kicker">Driver card</div><h2>${esc(d.name)}</h2>
    ${st ? `<div class="ms-tiles">${tile(st.events, st.events === 1 ? 'event' : 'events')}${tile(st.runs, st.runs === 1 ? 'run' : 'runs')}${tile(st.wins, st.wins === 1 ? 'win' : 'wins')}${tile(st.podiums, st.podiums === 1 ? 'podium' : 'podiums')}</div><p class="dc-f"><b>${fieldText(st)}</b> of the field beaten</p>` : ''}
    ${t ? `<div class="dc-t">${photoOf(t) ? `<img src="${esc(photoOf(t))}" alt="">` : ''}<div><b>${t.number ? '#' + esc(t.number) + ' ' : ''}${esc(t.name)}</b><div class="sub">${esc([t.model, t.scale].filter(Boolean).join(' \u00b7 '))}</div></div></div>` : ''}
    ${d.trophies?.length ? `<h3>Trophies</h3>${d.trophies.map(x => `<div class="ms-line"><span>${esc(x)}</span></div>`).join('')}` : ''}
    ${d.badges?.length ? `<h3>Badges</h3><div class="dc-b">${d.badges.map(x => `<span class="pill">\u2605 ${esc(x)}</span>`).join('')}</div>` : ''}</div>`;
}
export async function publicCard(app, id, unsubs) {
  let live = true; unsubs.push(() => { live = false; });
  app.innerHTML = G.sk(2);
  let d = null, err = false; try { d = okId(id) ? await G.db().get('driverCards/' + id) : null; } catch (e) { err = true; }
  if (!live) return;
  app.innerHTML = d ? cardHTML(d) + '<p><a href="#/">See events</a></p>' : `<div class="card"><h1>${err ? 'Couldn\u2019t load this card' : 'This card isn\u2019t available'}</h1><p>${err ? 'Check your connection and try again.' : 'The driver may have turned it off, or the link is incomplete.'}</p><a class="btn" href="#/">See events</a></div>`;
}

// ---- settings: #/me/card ----
export async function cardPage(app, unsubs, head) {
  const uid = G.user().uid; let live = true; unsubs.push(() => { live = false; S = null; });
  S = KEEP?.uid === uid ? {...KEEP, app, head, adult: false} : null;
  if (S) draw(); else app.innerHTML = head + '<p class="muted">Loading\u2026</p>';
  const go = oneAtATime(async () => {
    if (!live || !G.contestsReady()) return;
    const was = S?.set; let set, x; try { [set, x] = await Promise.all([G.db().get(setPath(uid)), load(uid)]); } catch (e) { if (live && !S) app.innerHTML = head + '<div class="card"><p>Your card didn\u2019t load. Check your connection and open this page again.</p></div>'; return; }
    if (!live || busy) return;
    S = {...x, uid, head, app, set: S && S.set !== was ? S.set : {...START, ...set, show: {...START.show, ...set?.show}}, adult: S?.adult}; if (S.set.carId && !S.cars.some(c => c.id === S.set.carId)) S.set.carId = '';
    draw(false); refreshCard(uid).catch(() => {});
  });
  let t = null; const soon = () => { clearTimeout(t); t = setTimeout(go, 200); }; unsubs.push(G.onContests(soon), () => clearTimeout(t));
  await go();
}
const now = () => build(S.uid, S.set, S.src, S.cars, S.prof);
function draw(force = true) {
  if (!S) return; KEEP = S; const {set, app, head, cars} = S, minor = saidMinor(S.src.entries);
  if (minor && !set.on) { showHTML(app, head + '<div class="card"><p><b>Driver cards are for drivers 18 and older.</b></p><p class="sub">Your last registration says you\u2019re 17 or younger. Your stats, badges and goals stay private to you.</p></div>', force); return; }
  showHTML(app, `${head}<div class="card"><p>${set.on ? '<span class="pill">On</span> Anyone with your link can see the card below.' : 'A page about you as a driver that you can share. <b>It\u2019s off:</b> nobody can see it until you turn it on.'}</p>
    <h3>What it shows</h3>${PARTS.map(([k, l, what]) => `<label class="dc-o"><input type="checkbox" data-dc="${k}" ${set.show[k] ? 'checked' : ''}><span><b>${l}</b><span class="sub">${what}</span></span></label>`).join('')}
    ${set.show.truck ? cars.length ? `<label class="f" for="dc_car">Which truck</label><select id="dc_car" data-dc="car"><option value="">Choose\u2026</option>${cars.map(c => `<option value="${esc(c.id)}" ${c.id === set.carId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : '<p class="sub">Add a truck to your garage first.</p>' : ''}
    <p class="sub">Your name shows as first name and last initial. Your email, goals, setup logs, penalties and youth drivers are never on it.</p>
    ${set.on ? `<div class="row wrap"><button class="btn pri" data-dcb="link">Share link</button><button class="btn" data-dcb="pic">Share picture</button><button class="btn" data-dcb="off">Turn off</button></div><p class="sub">Turning it off deletes the card, and the link stops working for good. If you turn it on again you get a new link.</p>`
      : `<label class="dc-o"><input type="checkbox" id="dc_adult" data-dc="adult" ${S.adult ? 'checked' : ''}><span>I\u2019m 18 or older, and I want this card to be public to anyone with the link.</span></label><p><button class="btn pri" data-dcb="on">Turn on my card</button></p>`}</div>
    <h2>${set.on ? 'Your card' : 'Preview'}</h2>${S.src.missed ? '<p class="note">Some events didn\u2019t load, so numbers may be missing here.</p>' : ''}${cardHTML(now())}`, force);
}
const oops = e => G.toast('Couldn\u2019t save: ' + (e?.message || e));
async function change(e) {
  const t = e.target.closest?.('[data-dc]'); if (!t || !S) return;
  const k = t.dataset.dc; if (k === 'adult') { S.adult = t.checked; return; }
  const was = S.set, X = S; S.set = k === 'car' ? {...was, carId: t.value} : {...was, show: {...was.show, [k]: t.checked}}; draw();
  document.querySelector(`[data-dc="${k}"]`)?.focus({preventScroll: true});
  if (busy) { S.set = was; draw(); return; }
  busy = true;
  // Hidden parts leave the public copy first; the settings follow.
  try { if (X.set.on) { if (X.src.missed) throw new Error('some events didn\u2019t load. Try again in a moment.'); await G.db().setQuiet('driverCards/' + X.set.id, build(X.uid, X.set, X.src, X.cars, X.prof), false); } await G.db().setQuiet(setPath(X.uid), X.set, false); }
  catch (x) { X.set = was; if (S === X) draw(); oops(x); }
  busy = false;
}
async function click(e) {
  const t = e.target.closest?.('[data-dcb]'); if (!t || !S || busy) return;
  const a = t.dataset.dcb, X = S;
  if (a === 'link') return shareLink(X.set.id, now().name);
  if (a === 'pic') return sharePicture(now());
  if (a === 'on' && !X.adult) return G.toast('Tick the box first: cards are for drivers 18 and older.');
  if (a === 'on' && X.src.missed) return G.toast('Some events didn\u2019t load. Try again in a moment.');
  if (a === 'off' && !confirm('Turn off your driver card? Its link stops working for good.')) return;
  busy = true; t.disabled = true;
  try {
    if (a === 'off') { await takeDown(X.uid, X.set); X.set = {...X.set, on: false, id: ''}; X.adult = false; G.toast('Your card is off.'); }
    else { const set = {...X.set, on: true, id: newId()}; await G.db().set(setPath(X.uid), set, false);
      try { await G.db().set('driverCards/' + set.id, build(X.uid, set, X.src, X.cars, X.prof), false); } catch (x) { await G.db().set(setPath(X.uid), {...set, on: false, id: ''}, false).catch(() => {}); throw x; }
      X.set = set; G.toast('Your card is on. Share the link with whoever you like.'); }
  } catch (x) { oops(x); }
  busy = false; if (S === X) draw();
}

// ---- sharing ----
const shareLink = (id, name) => shareUrl(linkOf(id), `${name}: driver card`, 'Your card\u2019s link');
export async function shareUrl(url, title, heading) {
  if (navigator.share) { try { await navigator.share({title, url}); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); G.toast('Link copied. Paste it anywhere to share.'); } catch (e) { G.ask({title: heading, message: 'Copy this link to share it:', value: url, readonly: true, ok: 'Done', cancel: ''}); }
}
export const image = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
// A blank picture in the theme's colors, with its two ways to draw: text that shrinks to fit, and a rounded box.
export function sheet(W, H) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), css = getComputedStyle(document.documentElement), v = (n, f) => css.getPropertyValue(n).trim() || f;
  const bg = v('--bg', '#efe6d2'), ink = v('--ink', '#1b1612'), acc = v('--acc', '#c4511a'), card = v('--card', '#fff'), head = v('--head', 'sans-serif');
  g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = acc; g.fillRect(0, 0, W, 22); g.fillRect(0, H - 22, W, 22);
  const text = (t, x, y, size, {w = 700, max = 920, align = 'left', font = 'system-ui, sans-serif', color = ink, a = 1} = {}) => { let s = size; do { g.font = `${w} ${s}px ${font}`; s -= 2; } while (g.measureText(t).width > max && s > 22);
    while (g.measureText(t).width > max && t.length > 4) t = t.slice(0, -2).trimEnd() + '\u2026'; g.textAlign = align; g.fillStyle = color; g.globalAlpha = a; g.fillText(t, x, y); g.globalAlpha = 1; };
  const box = (x, y, w, h) => { g.fillStyle = card; g.beginPath(); g.roundRect(x, y, w, h, 24); g.fill(); };
  return {cv, g, acc, head, text, box};
}
// A 1080 x 1350 picture with the same parts as the card.
export async function cardPicture(d) {
  const W = 1080, H = 1350, {cv, g, acc, head, text, box} = sheet(W, H);
  const mark = await image('icon-192.png'); if (mark) g.drawImage(mark, 80, 66, 84, 84);
  text('SWITCHBACK DRIVER CARD', 184, 122, 34, {a: .75}); text(d.name, 80, 262, 104, {w: 800, font: head});
  let y = 310; const s = d.stats, pic = photoOf(d.truck) && await image(photoOf(d.truck));
  if (s) { [[s.events, 'event'], [s.runs, 'run'], [s.wins, 'win'], [s.podiums, 'podium']].forEach(([n, l], i) => { const x = 80 + i * 236; box(x, y, 212, 170); text(String(n), x + 106, y + 98, 84, {w: 800, align: 'center', font: head, max: 190}); text(n === 1 ? l : l + 's', x + 106, y + 144, 30, {w: 500, align: 'center', max: 190, a: .75}); });
    y += 262; text(`${fieldText(s)} of the field beaten`, 80, y, 50, {w: 800}); y += 44; }
  if (d.truck) { const h = pic ? 250 : 130; box(80, y, 920, h); let x = 116;
    if (pic) { const w = 380, k = Math.max(w / pic.width, h / pic.height); g.save(); g.beginPath(); g.roundRect(80, y, w, h, 24); g.clip(); g.drawImage(pic, 80 + (w - pic.width * k) / 2, y + (h - pic.height * k) / 2, pic.width * k, pic.height * k); g.restore(); x = 80 + w + 32; }
    text(`${d.truck.number ? '#' + d.truck.number + ' ' : ''}${d.truck.name}`, x, y + h / 2 - 4, 48, {w: 800, max: 964 - x}); text([d.truck.model, d.truck.scale].filter(Boolean).join(' \u00b7 '), x, y + h / 2 + 42, 30, {w: 500, max: 964 - x, a: .75}); y += h + 40; }
  const rows = (d.trophies || []).slice(0, Math.max(0, Math.min(6, Math.floor((H - 150 - y - 60 - (d.badges?.length ? 60 : 0)) / 52))));
  if (rows.length) { text('Trophies', 80, y + 40, 44, {w: 800, font: head}); y += 60; rows.forEach(r => { y += 52; text('\u2605', 80, y, 32, {color: acc}); text(r, 126, y, 34, {w: 500, max: 874}); }); y += 40; }
  if (d.badges?.length) text(`${d.badges.length} badge${d.badges.length === 1 ? '' : 's'} unlocked`, 80, y + 44, 42, {w: 800});
  text(location.host, W / 2, H - 58, 32, {w: 600, align: 'center', a: .65});
  return new Promise(ok => cv.toBlob(ok, 'image/png'));
}
async function sharePicture(d) { await document.fonts?.ready; return shareBlob(await cardPicture(d), 'driver-card.png', `${d.name}: driver card`); }
export async function shareBlob(blob, name, title) {
  if (!blob) return G.toast('Couldn\u2019t make the picture.');
  const file = new File([blob], name, {type: 'image/png'});
  if (navigator.canShare?.({files: [file]})) { try { await navigator.share({files: [file], title}); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
