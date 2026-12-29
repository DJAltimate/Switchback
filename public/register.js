// Register tab: the registration form, youth and parent details, and saving an entry.
// Moved out of app.js unchanged; app.js passes in what it owns through G (live getters).
import {alertSlot, fillAlerts, warmAlerts} from './alertsetup.js';
import {formAsks} from './firsttime.js';
import {DEMO} from './lib/store.js';
import {eventOnly, compClassOf} from './lib/classes.js';
import {normNumber, numberError, numberDocId, wanted, clashes} from './lib/numbers.js';
import {compById, contestSeasonId, seasonById} from './orgs.js';
import {formOf, fieldsHTML, missingAnswers, cleanAnswers} from './forms.js';
import {splitRequest, placeInLine} from './lib/waitlist.js';
import {loadProfile, loadCars, saveProfile, carNum} from './profile.js';
import {ask} from './lib/ask.js';
import {totals, nick} from './lib/youth.js';
import {calEvents, icsText, googleLinks} from './lib/ics.js';
import {tzOf, eventDays, regState, regLine, fmtWhen, closeShown} from './lib/regwindow.js';
import {ssRegInit, ssRegHTML, ssCheck, ssChanged, ssSnapshot, ssSaveFromForm} from './showshine.js';
import {truckOptions, truckNote, onlyTruck, fitLine, fitFor, noTrucks} from './classfit.js';
import {fits, truckSnap, wrongScale, rightScale, enteredCars, scaleOn} from './lib/fit.js';
import {initQuick, quickOn, quickStart, quickHTML, quickSubmit, quickNext} from './regquick.js';
import {syncReg} from './regsync.js';
import {initDates, moreDatesCheck, moreDatesSave} from './multidate.js';
import {regFor} from './early.js';
import {saveWithEmail} from './contacts.js';
import {formFrom, deskCar, deskKey} from './lib/deskedits.js';
import {formKey, sameTrucks} from './lib/regsame.js';
let G = {};
export function initRegister(g) { G = g;
  // After app.js has taken in the change (its listeners run in the same event).
  ['input', 'change', 'regcheck'].forEach(n => document.addEventListener(n, e => { if (n === 'regcheck' || e.target.closest?.('#rf')) setTimeout(regCheck, 0); }));
  initQuick(g, {reg, redraw: () => register(), radio, minorBox, parentBox, classPicker, totalHTML: regTotalHTML, perClass, isMinor, saveButton}); initDates(g, {prepareEntry, claimNumbers, saveTruckNumbers, takeSpots}); }
// ---------- registration ----------
const reg = {};
function register() {
  const c = G.ST.c, body = G.$('#tabbody');
  if (!G.user) { body.innerHTML = `<div class="card"><p>Please sign in to register.</p><a class="btn pri" href="#/signin">Sign in</a></div>`; return; }
  const mine = G.ST.mine, rs = regFor(c, G.now()), wd = !!mine?.withdrawn; G.regTimer(c);
  if (!rs.open && (!mine || wd)) { body.innerHTML = `<div class="card"><span class="pill w">${G.esc(regLine(rs))}</span>${wd ? '<p>You withdrew from this event.</p>' : ''}</div>`; return; }
  const locked = !rs.open;   // closed, but already registered: details can change, classes can't
  if (G.ST.profile === undefined) { G.ST.profile = null; Promise.all([loadProfile(G.user.uid), loadCars(G.user.uid)]).then(([p, cars]) => { G.ST.profile = p || {}; G.ST.cars = cars;
    if (!G.ST.mine && p?.first && reg.cid === G.ST.cid && !reg.typed) { reg.first = p.first; reg.last = p.last || reg.last; } if (G.ST.tab === 'register') register(); }); }
  if (!reg.init || reg.cid !== G.ST.cid) {
    Object.assign(reg, {init: true, cid: G.ST.cid, cars: {}, first: G.ST.profile?.first || (G.user.name || '').split(' ')[0] || '', last: G.ST.profile?.last || (G.user.name || '').split(' ').slice(1).join(' '), heard: '', prev: '', setup: '', judge: '', adult: '', young: 0, counts: {}, self: {}, kidCounts: {}, carsFor: {}, parent: false, kidNames: [], kidFirst: [], kidConsent: false, ack: false, age13: false, freeAsk: false, answers: {}}, mine ? formFrom(mine) : {}, mine?.kidFirst ? {kidFirst: mine.kidFirst} : {});
    reg.base = deskKey(mine); if (mine && !mine.form?.self) migrateReg(mine);
    // Older entries kept these two answers as their own fields.
    reg.answers = {...(reg.heard ? {heard: reg.heard} : {}), ...(reg.prev ? {prev: reg.prev} : {}), ...(reg.answers || {})};
    const {was, ...start} = reg; reg.was = JSON.parse(JSON.stringify(start));   // what's saved, to tell if the form changes it
    ssRegInit(G.ST.cid, (G.ST.ssEntries || []).find(x => x.id === G.user.uid), true);
    if (quickOn(c)) quickStart();
  }
  ssRegInit(G.ST.cid, (G.ST.ssEntries || []).find(x => x.id === G.user.uid));
  const F = formOf(c);
  const maxD = 1 + (F.askYoung ? Number(reg.young || 0) : 0);
  const untilTxt = rs.until ? ` until ${G.esc(fmtWhen(closeShown(rs.until, rs.tz), rs.tz))}` : ' while registration is open';
  const head = `${wd ? '<div class="note">You withdrew from this event. If your plans change, register again below.</div>'
    : locked ? '<div class="note"><b>Registration is closed.</b> You can still update your details or withdraw. Classes can\u2019t be changed now; ask an organizer if you need to.</div>'
    : mine && G.ST.regSaving ? ''
    : mine ? `<div class="good">You are registered. You can change your entries${untilTxt}.${G.ST.regMsg?.cid === G.ST.cid ? '' : calButtons({...mine, uid: G.user.uid})}</div>` : ''}`;
  body.innerHTML = quickOn(c) ? quickHTML({head, mine, wd, locked}) : `${head}
  <form id="rf">
  <label class="f">First name</label><input type="text" name="first" value="${G.esc(reg.first)}" required maxlength="40">
  <label class="f">Last name</label><input type="text" name="last" value="${G.esc(reg.last)}" required maxlength="40">
  <label class="f">Email</label><input type="email" value="${G.esc(G.user.email)}" disabled>
  ${fieldsHTML(F, reg.answers, G.esc)}
  <label class="f">Are you 18 or older? (sets your entry fee)</label>${radio('adult', ['Yes, 18 or older', 'No, 17 or younger'])}
  ${minorBox()}
  ${F.askYoung ? parentBox(F) : ''}
  ${F.setup ? `<label class="f">${G.esc(F.setupLabel)}</label>${radio('setup', ['Yes, happy to help', 'No'])}` : ''}
  ${F.judge ? `<label class="f">${G.esc(F.judgeLabel)}</label>${radio('judge', [['confident', 'Yes, I feel confident judging'], ['learn', "I haven't judged before but I'm willing to learn"], ['no', 'No']])}` : ''}
  ${F.freeAsk && F.freeAskLabel ? `<label class="f"><input type="checkbox" name="freeAsk" ${reg.freeAsk ? 'checked' : ''}> ${G.esc(F.freeAskLabel)}</label>` : ''}
  <h2>Classes</h2>${G.ST.cars && !G.ST.cars.length ? '<p class="sub">Tip: add your trucks in <a href="#/me">My garage</a> to pick which truck runs each class, and keep your car number between events.</p>' : ''}${F.classIntro ? `<p>${G.esc(F.classIntro)}</p>` : ''}<p class="sub">${perClass(F) > 1 ? `Choose how many entries (trucks) each driver enters in each class, up to ${perClass(F)}.` : 'Tick the classes each driver enters.'}</p>
  <div id="regcls">${classPicker(F)}</div>
  <div class="regtot" id="regtot">${regTotalHTML()}</div>
  ${ssRegHTML(G.ST.cars)}
  <label class="f"><input type="checkbox" name="ack" ${reg.ack ? 'checked' : ''}> I have read the rules for the classes I chose.</label>
  ${saveButton(mine, wd)}
  ${mine && !wd ? (mine.present ? '<p class="sub">You\u2019re checked in. To withdraw now, see the check-in table.</p>' : '<p><button type="button" class="btn warn" data-a="withdraw">Withdraw from this event</button></p>') : ''}<div id="rmsg">${G.ST.regMsg && G.ST.regMsg.cid === G.ST.cid ? G.ST.regMsg.html : ''}</div></form>`;
  if (locked) body.querySelectorAll('[data-rself], [data-rkid], select[name=young], input[name=adult], input[name=parent]').forEach(x => { x.disabled = true; });
  if (quickOn(c)) { liveNumbers(); quickNext(); }
  regCheck(); warmAlerts(c.id || G.ST.cid); fillAlerts();
}
const saveButton = (mine, wd) => `<p><button class="btn pri big" type="submit" data-regsave>${mine && !wd ? 'Update registration' : 'Submit registration'}</button></p><p class="sub" id="regsame" role="status" hidden>\u2713 Your registration is up to date. If you change something above, you can update it here.</p>`;
// Does the form differ from the saved registration? Yes when there's nothing complete to compare it with.
function regChanged() {
  const st = G.ST, c = st.c, m = st.mine; if (!m || m.withdrawn || !m.form?.self || !reg.was) return true;
  const now = chosen(c, reg);
  if (formKey(reg, now) !== formKey(reg.was, chosen(c, reg.was)) || ssChanged()) return true;
  return !!st.cars && !sameTrucks(trucksFor(c, reg, now, m).carsFor, m.carsFor);   // until the garage loads, trucks can't be changed
}
// "Update registration" only works when there's something to update.
function regCheck() {
  const b = document.querySelector('#rf [data-regsave]'); if (!b || G.ST.tab !== 'register' || reg.cid !== G.ST.cid) return;
  const same = !G.ST.regSaving && !regChanged(), note = G.$('#regsame');
  b.disabled = same; if (note) note.hidden = !same;
}
// Only someone 17 or younger sees the 12-and-under note and must certify they're 13 or older.
const isMinor = () => String(reg.adult || '').startsWith('No');
const isAdultReg = () => String(reg.adult || '').startsWith('Yes');
function minorBox() {
  if (!isMinor()) return '<div id="minorbox"></div>';
  return `<div id="minorbox"><div class="note minornote">Drivers 12 and under can\u2019t register themselves. A parent or legal guardian registers in their own name and adds them as youth drivers. If you\u2019re 12 or under, please ask your parent or guardian to register for you.</div>
    <label class="f"><input type="checkbox" name="age13" ${reg.age13 ? 'checked' : ''}> I certify that I am 13 years of age or older. <span class="req">*</span></label></div>`;
}
const perClass = F => Math.max(1, Math.min(6, Number(F.perClass) || 1));
const maxKids = F => Math.max(1, Math.min(6, Number(F.maxYoung) || 5));
const kidsOn = (r = reg) => String(r.adult || '').startsWith('Yes') && !!r.parent;
const nKids = (F, r = reg) => kidsOn(r) ? Math.max(1, Math.min(maxKids(F), Number(r.young) || 1)) : 0;
function parentBox(F) {
  const on = isAdultReg(), n = nKids(F);
  return `<div id="parentbox"><label class="f ${on ? '' : 'off'}"><input type="checkbox" name="parent" ${on ? '' : 'disabled'} ${on && reg.parent ? 'checked' : ''}> Check here if you are a parent bringing youth drivers (12 and under)</label>
  ${kidsOn() ? `<div class="kidbox"><label class="f">How many youth drivers are you bringing?</label><select name="young">${Array.from({length: maxKids(F)}, (_, i) => `<option ${n === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
    <label class="f" style="font-weight:400"><input type="checkbox" name="kidConsent" ${reg.kidConsent ? 'checked' : ''}> I agree my youth drivers\u2019 first names or nicknames may be shown on the event scoreboard, results and score cards.</label>
    ${reg.kidConsent ? '<p class="sub">First name or nickname only, never a last name. Optional.</p>' : '<p class="sub">Without this, they show as Youth Driver 1, 2\u2026 everywhere.</p>'}
    ${reg.kidConsent || formAsks(F) ? Array.from({length: n}, (_, j) => `<div class="row kidnick"><span>Youth Driver ${j + 1}</span>${reg.kidConsent ? `<input type="text" data-nick="${j}" maxlength="20" placeholder="e.g. Sam or Turbo" value="${G.esc(reg.kidNames?.[j] || '')}" autocomplete="off">` : ''}${formAsks(F) ? `<label class="tick"><input type="checkbox" data-kfirst="${j}" ${reg.kidFirst?.[j] ? 'checked' : ''}> First time competing with us</label>` : ''}</div>`).join('') : ''}</div>` : ''}</div>`;
}
const regKid = j => (reg.kidConsent && nick(reg.kidNames?.[j])) || `Youth Driver ${j + 1}`;
function entryCtl(F, val, attrs, fee) {
  const m = perClass(F);
  return m > 1 ? `<select ${attrs}>${Array.from({length: m + 1}, (_, n) => `<option value="${n}" ${Number(val) === n ? 'selected' : ''}>${n ? `${n} entr${n > 1 ? 'ies' : 'y'} \u00d7 $${fee}` : 'Not entering'}</option>`).join('')}</select>`
    : `<label class="ck"><input type="checkbox" ${attrs} ${Number(val) ? 'checked' : ''}> $${fee}</label>`;
}
function classPicker(F) {
  const c = G.ST.c, n = nKids(F), adult = !isMinor();
  return (c.classes || []).map(k => {
    const mine = Number(reg.self?.[k.id]) || 0, kc = reg.kidCounts?.[k.id] || [], any = mine + kc.slice(0, n).reduce((a, x) => a + (Number(x) || 0), 0);
    return `<div class="regcls"><div class="regclsh"><b>${G.esc(k.name)}</b> <span class="sub">$${k.feeAdult} adult \u00b7 $${k.feeYoung} youth</span> <span class="spots" data-k="${k.id}">${spotsPill(k)}</span></div>
      <div class="regrow"><span>${n ? 'You' : 'Enter'}</span>${entryCtl(F, mine, `data-rself="${k.id}"`, adult ? k.feeAdult : k.feeYoung)}</div>
      ${Array.from({length: n}, (_, j) => `<div class="regrow"><span>${G.esc(regKid(j))}</span>${entryCtl(F, kc[j] || 0, `data-rkid="${k.id}" data-j="${j}"`, k.feeYoung)}</div>`).join('')}
      ${any > 0 ? fitLine(k, menuCars(k), G.ST.cars) : ''}${carPickers(k, mine, kc.slice(0, n))}
      ${any > 0 && k.rules ? `<details><summary>Rules for ${G.esc(k.name)}</summary><div class="rules">${G.esc(k.rules)}</div></details>` : ''}</div>`;
  }).join('');
}
// The garage, with a truck an organizer allowed in this entry at check-in marked as such.
const okCars = (kid, key) => { const x = G.ST.mine?.carsFor?.[kid]?.[key]; return x?.allowed ? G.ST.cars.map(c => (c.id === x.id ? {...c, allowed: true} : c)) : G.ST.cars; };
// The trucks to list for a class: the whole garage, or only the right scales when the event is set up that way.
const menuCars = (k, cars = G.ST.cars) => (scaleOn(G.ST.c, k) ? rightScale(cars, fitFor(k), enteredCars(G.ST.mine, k.id)) : cars);
// One truck picker per entry. The same truck can run for more than one driver ("shared with ...").
function carPickers(k, mine, kc) {
  if (!G.ST.cars?.length) return '';
  const rows = []; for (let t = 0; t < mine; t++) rows.push({key: `s${t}`, who: mine > 1 ? `You, truck ${t + 1}` : 'You'});
  kc.forEach((n, j) => { for (let t = 0; t < (Number(n) || 0); t++) rows.push({key: `k${j}_${t}`, who: Number(n) > 1 ? `${regKid(j)}, truck ${t + 1}` : regKid(j)}); });
  if (!rows.length) return '';
  const list = menuCars(k); if (!list.length) return noTrucks(k, quickOn(G.ST.c) && regFor(G.ST.c, G.now()).open);
  setTimeout(liveNumbers, 0);
  // A truck brought along from another event that isn't listed here is left out, not entered unseen.
  const gone = id => id && !list.some(x => x.id === id) && G.ST.cars.some(x => x.id === id);
  rows.forEach(r => { const now = reg.carsFor?.[k.id] || {}; if (gone(now[r.key])) { const {[r.key]: _, ...rest} = now; reg.carsFor = {...reg.carsFor, [k.id]: rest}; } });
  if (gone(reg.cars?.[k.id])) { const {[k.id]: _, ...rest} = reg.cars; reg.cars = rest; }
  // A row nobody has touched starts with the one truck that fits, when there's only one.
  if (G.ST.profile) rows.forEach(r => { const now = reg.carsFor?.[k.id] || {}; if (now[r.key] !== undefined || (r.key === 's0' && reg.cars?.[k.id])) return;
    const id = onlyTruck(list, k, Object.values(now)); if (id) reg.carsFor = {...(reg.carsFor || {}), [k.id]: {...now, [r.key]: id}}; });
  const pick = reg.carsFor?.[k.id] || {}, dflt = G.ST.profile?.carNumber || '';
  const lab = x => `${carNum(x, dflt) ? '#' + carNum(x, dflt) + ' ' : ''}${x.name}${scaleOn(G.ST.c, k) && !x.scale && fitFor(k).scales.length ? ' (add a scale)' : ''}`;
  return `<div class="carpicks">${rows.map(r => { const v = pick[r.key] || (r.key === 's0' ? reg.cars?.[k.id] || '' : ''), shared = v ? rows.filter(o => o.key !== r.key && (pick[o.key] || (o.key === 's0' ? reg.cars?.[k.id] : '')) === v).map(o => o.who) : [];
    const cars = menuCars(k, okCars(k.id, r.key)), car = v && cars.find(x => x.id === v), cc = ccFor(k), own = reg.numFor?.[k.id]?.[r.key];
    const numIn = car && cc ? `<label class="sub numin"># in ${G.esc(k.name)} <input inputmode="numeric" maxlength="3" data-rnum="${k.id}" data-key="${r.key}" value="${G.esc(own ?? car.classNumbers?.[cc.id] ?? '')}" placeholder="${G.esc(carNum(car, dflt))}"></label>` : '';
    return `<div class="regrow carrow"><span class="sub">${G.esc(r.who)}: truck</span><select data-rcar="${k.id}" data-key="${r.key}"><option value="">Not picked yet</option>${truckOptions(cars, k, v, lab)}</select>${numIn}</div>${truckNote(car, k)}${numIn ? `<div class="numnote" data-nn="${k.id}|${r.key}"></div>` : ''}${shared.length ? `<div class="sharednote">Shared with ${G.esc(shared.join(', '))}</div>` : ''}`; }).join('')}</div>`;
}
// The competition class an event class races for numbers in (none for event-only classes or one-off events).
function ccFor(k, c = G.ST.c) {
  const comp = compById(c?.compId || ''); if (!comp?.classes?.length) return null;
  return eventOnly(k, comp.classes, seasonById(contestSeasonId(c))) ? null : compClassOf(k, comp.classes);
}
// The number a truck races with in a class: what was typed on this form, else the truck's number for that class, else
// its own number (or the driver's default).
function slotNumber(k, key, car, c = G.ST.c, r = reg, st = G.ST) {
  const typed = r.numFor?.[k.id]?.[key], cc = ccFor(k, c);
  return String((typed != null && String(typed).trim() !== '' ? typed : '') || (cc && car?.classNumbers?.[cc.id]) || carNum(car, st.profile?.carNumber) || '').trim();
}
// Live number check under each truck row: free, already yours, or someone else's.
const NUMCACHE = {}; let numTimer = 0;
function liveNumbers() {
  clearTimeout(numTimer);
  numTimer = setTimeout(async () => {
    for (const el of document.querySelectorAll('[data-nn]')) {
      const [kid, key] = el.dataset.nn.split('|'), k = (G.ST.c.classes || []).find(x => x.id === kid), id = reg.carsFor?.[kid]?.[key] || (key === 's0' ? reg.cars?.[kid] : ''), car = (G.ST.cars || []).find(x => x.id === id), cc = k && ccFor(k);
      if (!k || !car || !cc) { el.innerHTML = ''; continue; }
      const raw = slotNumber(k, key, car), num = normNumber(raw);
      if (!raw) { el.innerHTML = '<span class="sub">No number yet: type one.</span>'; continue; }
      if (num === null) { el.innerHTML = `<span class="bad">${G.esc(numberError(raw))}</span>`; continue; }
      const docId = numberDocId(G.ST.c.compId, cc.id, num);
      if (!(docId in NUMCACHE)) { try { NUMCACHE[docId] = await G.db.get('numbers/' + docId); } catch (e) { NUMCACHE[docId] = null; } }
      const d = NUMCACHE[docId], cur = el.isConnected ? el : null; if (!cur) continue;
      cur.innerHTML = !d ? `<span class="good">#${G.esc(num)} is free in ${G.esc(cc.name)}. It\u2019s yours once you register.</span>`
        : d.uid === G.user?.uid ? `<span class="good">#${G.esc(num)} is yours in ${G.esc(cc.name)}.</span>`
        : `<span class="bad">#${G.esc(num)} in ${G.esc(cc.name)} is taken${d.name ? ` (${G.esc(d.name)})` : ''}. Type another number.</span>`;
    }
  }, 300);
}
// The entry fee before any free entries: the registrant's entries at their rate, youth drivers' at the youth rate.
function regTotalHTML() {
  const F = formOf(G.ST.c), n = nKids(F), adult = !isMinor(); let tot = 0, cnt = 0;
  (G.ST.c.classes || []).forEach(k => { const m = Number(reg.self?.[k.id]) || 0, kids = (reg.kidCounts?.[k.id] || []).slice(0, n).reduce((a, x) => a + (Number(x) || 0), 0);
    tot += m * (adult ? k.feeAdult : k.feeYoung) + kids * k.feeYoung; cnt += m + kids; });
  return cnt ? `<b>Total: $${tot}</b> <span class="sub">for ${cnt} entr${cnt === 1 ? 'y' : 'ies'}, paid at check-in</span>` : '<span class="sub">No classes chosen yet.</span>';
}
// Older registrations only had a count per class: the first entry was the registrant's (if 18+), the rest youth drivers.
function migrateReg(m) {
  const self = {}, kc = {}; let kids = Number(m.young) || 0;
  Object.entries(m.counts || {}).forEach(([k, n]) => { n = Number(n) || 0; const mine = m.adult ? Math.min(1, n) : n; if (mine) self[k] = mine; const rest = n - mine; if (rest > 0) { kc[k] = Array.from({length: rest}, () => 1); kids = Math.max(kids, rest); } });
  Object.assign(reg, {self, kidCounts: kc, parent: !!(m.adult && kids), young: kids || 0, kidNames: m.kidNames || [], kidConsent: !!m.kidConsent});
}
function regRedraw(part) {
  const F = formOf(G.ST.c);
  if (part !== 'cls') { const mb = G.$('#minorbox'); if (mb) mb.outerHTML = minorBox(); const pb = G.$('#parentbox'); if (pb && F.askYoung) pb.outerHTML = parentBox(F); }
  const rc = G.$('#regcls'); if (rc) rc.innerHTML = classPicker(F); liveNumbers();
  const rt = G.$('#regtot'); if (rt) rt.innerHTML = regTotalHTML();
  regCheck();
}
// "3 spots left", "Full: 2 waiting", or your place in the waitlist.
function othersUsage() {
  const u = JSON.parse(JSON.stringify(G.ST.classUse || {})), m = G.ST.mine;
  if (m) Object.entries(m.counts || {}).forEach(([k, n]) => { if (u[k]) u[k].used -= n; });
  if (m) Object.keys(m.wait || {}).forEach(k => { if (u[k]) u[k].line = (u[k].line || []).filter(w => w.id !== m.id); });
  return u;
}
function spotsPill(k) {
  const lim = Number(k.limit) || 0; if (!lim) return '';
  const u = G.ST.classUse?.[k.id], mineWait = G.ST.mine?.wait?.[k.id];
  if (mineWait?.n) return `<span class="pill w">waitlist: you\u2019re #${placeInLine(G.ST.classUse || {}, k.id, G.ST.mine.id) || '?'}</span>`;
  if (!u) return `<span class="pill">limit ${lim}</span>`;
  const left = lim - u.used;
  return left > 0 && !u.waiting ? `<span class="pill">${left} spot${left > 1 ? 's' : ''} left</span>` : `<span class="pill w">full${u.waiting ? ` \u00b7 ${u.waiting} waiting` : ''}: you can join the waitlist</span>`;
}
function radio(name, opts) {
  return '<div class="radio">' + opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<label><input type="radio" name="${name}" value="${G.esc(v)}" ${reg[name] === v ? 'checked' : ''}> ${G.esc(l)}</label>`; }).join('') + '</div>';
}
// The numbers this registration races with in competition classes: [{classId, num, holder, name, id, doc}], or a
// string saying what's wrong (a bad number, two of the family on one number, or a number another driver holds).
async function numberCheck(c, counts, self, kidCounts, carsFor, kidIds, kidNames, name, st) {
  const comp = compById(c.compId || ''), se = seasonById(contestSeasonId(c)), slots = [], dflt = st.profile?.carNumber || '';
  for (const k of c.classes || []) {
    if (!Number(counts[k.id])) continue;
    const cc = comp?.classes?.length && !eventOnly(k, comp.classes, se) ? compClassOf(k, comp.classes) : null;
    const one = (key, holder, who) => { const car = carsFor[k.id]?.[key], num = car ? car.number : key === 's0' ? dflt : '';
      if (num && normNumber(num) === null) throw `${car ? `${car.name}\u2019s number` : 'Your default car number'} "${num}" isn\u2019t a car number any more. Numbers are 1 to 999, digits only, and 666 isn\u2019t allowed. Change it in My garage, then register.`;
      slots.push({compClassId: cc?.id || '', num, holder, name: who, cls: k.name}); };
    try {
      for (let t = 0; t < (Number(self[k.id]) || 0); t++) one(`s${t}`, `${G.user.uid}#self`, name);
      (kidCounts[k.id] || []).forEach((n, j) => { for (let t = 0; t < (Number(n) || 0); t++) if (kidIds[j]) one(`k${j}_${t}`, `${G.user.uid}#kid:${kidIds[j]}`, `${kidNames[j] || 'Youth driver'} (${name})`); });
    } catch (e) { return String(e); }
  }
  if (!c.compId || c.practice) return [];   // practice events reserve no numbers
  const list = wanted(slots), clash = clashes(list);
  if (clash.length) { const [cid, num] = clash[0].split('~'); return `Two of your drivers would both race #${num} in ${comp.classes.find(x => x.id === cid)?.name || 'one class'}. Each driver in a class needs their own number.`; }
  for (const s of list) {
    s.id = numberDocId(c.compId, s.classId, s.num);
    try { s.doc = await G.db.get('numbers/' + s.id); } catch (e) { s.doc = null; }
    if (s.doc && s.doc.holder !== s.holder) return `#${s.num} in ${comp.classes.find(x => x.id === s.classId)?.name || 'this class'} belongs to ${s.doc.name || 'another driver'}. Pick a truck with another number, or change the number in My garage.`;
  }
  return list;
}
// Claims new numbers and marks held ones as still in use. Reads each number again as it claims it: another driver may have
// taken it since numberCheck, or another date of this same registration may have claimed it for this driver.
// Returns the ones someone else got first, [{id, num, by, cls}].
async function claimNumbers(c, list) {
  const uid = G.user.uid, lost = [];
  for (const s of list || []) { let by = '';
    const r = await G.db.guarded(['numbers/' + s.id], ([d]) => { by = ''; if (d && d.holder !== s.holder) { by = d.name || 'another driver'; return 'taken'; }
      return d ? {lastAt: Date.now(), name: s.name} : {compId: c.compId, classId: s.classId, num: s.num, uid, holder: s.holder, name: s.name, at: Date.now(), lastAt: Date.now()}; }).catch(() => '');
    if (r === 'taken') lost.push({id: s.id, num: s.num, by, cls: compById(c.compId)?.classes?.find(x => x.id === s.classId)?.name || 'this class'}); }
  return lost;
}
// What to tell a driver whose number went to someone else while they were registering.
const lostHTML = list => [...new Map(list.map(x => [x.id, x])).values()].map(x => `<p><b>Car number:</b> #${G.esc(x.num)} in ${G.esc(x.cls)} was just taken by ${G.esc(x.by)}. You\u2019re still registered. Please type another number next to your truck below, then update your registration.</p>`).join('');
// Two people can take the last spot in a class at the same moment, because each phone only knows the count it last saw.
// Once the registration is saved, the server settles it: spots over the limit go to the waitlist, last in line.
// Returns their spots as they are now, {counts, wait}, or null when the server can't be reached (tried twice).
async function takeSpots(cid) {
  if (DEMO) return null;
  const ask = async () => { const r = await fetch('/api/reg-sync', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid, uid: G.user.uid, idToken: await G.db.idToken()})}); if (!r.ok) throw new Error('sync ' + r.status); return (await r.json()).mine || null; };
  return Promise.race([ask().catch(() => ask()).catch(() => null), new Promise(r => setTimeout(r, 15000, null))]);
}
async function submitReg(form) {
  const st = G.ST; if (st.regBusy) return;   // a second tap while the first is still saving
  st.regBusy = true; try { await submitOnce(st); } finally { st.regBusy = false; }
}
// st = this event's live data. Saving can take a while, and the driver may open another page meanwhile, so G.ST isn't used once it starts.
async function submitOnce(st) {
  if (quickOn(G.ST.c) && quickSubmit()) return;
  const c = st.c, cid = st.cid, msg = G.$('#rmsg'), r = reg;
  // The message sits under the form, below the fold on a phone, so bring it into view.
  // (The form can be redrawn while saving, so the message is found again each time.)
  const say = html => { const el = G.ST === st && G.$('#rmsg'); if (el) { el.innerHTML = html; fillAlerts(); el.scrollIntoView({behavior: 'smooth', block: 'center'}); } };
  const bad = t => { st.regMsg = null; say(`<div class="note">${G.esc(t)}</div>`); };
  // The check-in desk changed this registration while the form was open: show their version instead of saving over it.
  if (st.mine && deskKey(st.mine) !== r.base) { reg.init = false; st.regMsg = null; register(); return say('<div class="note"><b>The check-in desk just changed your registration.</b> The form now shows their changes. Make yours again if you still need them, then save.</div>'); }
  // Nothing changed: saving again would only send another confirmation email.
  if (!regChanged()) { st.regMsg = null; regCheck(); return say('<div class="good">Your registration is already up to date.</div>'); }
  if (!regFor(c, G.now()).open && (!st.mine || st.mine.withdrawn)) return bad('Registration closed while this form was open, so it wasn\u2019t saved. Ask an organizer if you can still get in.');
  const sent = JSON.parse(JSON.stringify({...r, was: null}));
  msg.innerHTML = '<p class="muted">Saving\u2026</p>';   // the checks ask the server too, so say so from the first moment
  const p = await prepareEntry(c, sent, {mine: st.mine, usage: othersUsage(), st}); if (p.err) return bad(p.err);
  const {entry, nums, classNums, split, ssSnap} = p;
  const more = quickOn(c) ? await moreDatesCheck(sent, entry, st) : null; if (typeof more === 'string') return bad(more);
  st.regMsg = {cid, html: '<p class="muted">Saving…</p>'}; msg.innerHTML = st.regMsg.html;
  // Nobody is told they're in until the server has it: on a poor signal the phone only holds it, and closing the app would leave it there.
  st.regSaving = true;
  const slow = setTimeout(() => { st.regMsg = {cid, html: '<div class="note"><b>Not saved yet.</b> The signal is slow, so your registration hasn\u2019t reached us. Keep this page open: it keeps trying, and this message changes when you\u2019re in.</div>'}; say(st.regMsg.html); }, 4000);
  try {
    await saveWithEmail(G.db, cid, G.user.uid, G.user.email, `contests/${cid}/entries/${G.user.uid}`, entry, true, 'patient');
    // Everything else that must reach the server goes at once, so little is lost if the app is closed now. Other dates ticked on
    // the new form each get their own entry (or a request, for a date that isn't open yet).
    const slowly = new Promise(r => setTimeout(r, 6000, [])), [now, others, lost] = await Promise.all([takeSpots(cid), more ? moreDatesSave(more) : null, Promise.race([claimNumbers(c, nums).catch(() => []), slowly])]);
    if (now) { Object.assign(split, {fit: now.counts, wait: now.wait}); Object.assign(entry, now); }
    clearTimeout(slow); if (r.cid === cid) { r.base = deskKey(entry); r.was = sent; }   // unless they've opened another event's form
    await ssSaveFromForm(G.user.uid, entry, ssSnap, st).catch(e => G.toast('Show and Shine entry not saved: ' + e.message));
    if (!c.practice) saveTruckNumbers(classNums);
    if (st.newKids?.length) { const kids = [...(st.profile?.kids || []), ...st.newKids].slice(-12); st.newKids = []; saveProfile(G.user.uid, {kids}).catch(() => {}); st.profile = {...(st.profile || {}), kids}; }
    if (!st.profile?.first || st.profile.first !== r.first.trim() || st.profile.last !== r.last.trim()) { saveProfile(G.user.uid, {first: r.first.trim(), last: r.last.trim()}).catch(() => {}); st.profile = {...(st.profile || {}), first: r.first.trim(), last: r.last.trim()}; }
    syncReg(G, cid, G.user.uid);   // already checked in: runs follow the change, and the check-in desk hears about it
    let emailed = false;
    if (!DEMO) { try { const res = await fetch('/api/confirm', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({contestId: cid, ...(others ? {more: others.cids} : {}), idToken: await G.db.idToken()})}); emailed = res.ok; } catch (e) {} }
    const waitK = Object.keys(split.wait || {}).map(k => (c.classes.find(x => x.id === k) || {}).name).filter(Boolean);
    st.regMsg = {cid, html: `<div class="good"><h3>${Object.keys(split.fit).length ? 'You\u2019re in!' : 'You\u2019re on the waitlist'}</h3>${waitK.length ? `<p><b>Waitlist:</b> ${G.esc(waitK.join(', '))} ${waitK.length > 1 ? 'are' : 'is'} full. You\u2019re in line and will be moved in automatically, with an email, if a spot opens.</p>` : ''}${lostHTML([...lost, ...(others?.lost || [])])}${others ? others.html : ''}${emailed ? 'A confirmation email with your class rules is on its way.' : DEMO ? '(Demo: an email would be sent here.)' : 'We could not send the confirmation email, but your entry is saved.'}${emailed ? ' It includes a calendar invite.' : ''}${G.ST === st ? calButtons({...entry, uid: G.user.uid}) : ''}</div>${Object.keys(split.fit).length ? alertSlot(cid, c.name, true) : ''}`};
    st.regSaving = false; if (G.ST === st && st.tab === 'register') { register(); say(st.regMsg.html); }
  } catch (e) { st.regSaving = false; bad('Could not save: ' + e.message); }
  finally { clearTimeout(slow); st.regSaving = false; }
}
// The truck numbers typed for a class are remembered on the truck for next time.
function saveTruckNumbers(classNums) {
  Object.entries(classNums || {}).forEach(([id, m]) => { G.db.set(`profiles/${G.user.uid}/cars/${id}`, {classNumbers: m}).catch(() => {}); const x = (G.ST.cars || []).find(q => q.id === id); if (x) x.classNumbers = {...(x.classNumbers || {}), ...m}; });
}
// Who's entered where: the registrant's own entries, and each youth driver's (only when a parent is bringing them).
function chosen(c, r) {
  const F = formOf(c), nk = F.askYoung ? nKids(F, r) : 0, cap = perClass(F), self = {}, kidCounts = {};
  (c.classes || []).forEach(k => { const m = Math.min(cap, Number(r.self?.[k.id]) || 0); if (m) self[k.id] = m;
    const a = (r.kidCounts?.[k.id] || []).slice(0, nk).map(x => Math.min(cap, Number(x) || 0)); if (a.some(Boolean)) kidCounts[k.id] = a; });
  return {nk, self, kidCounts, counts: totals(self, kidCounts, nk)};
}
// The truck for each entry, with its name and number as they are now (results keep them even if the garage changes).
function trucksFor(c, r, {self, kidCounts, counts}, mine, other = false, st = G.ST) {
  const carsFor = {}, classNums = {}, carOf = (id, kid, key) => { const x = (st.cars || []).find(c => c.id === id), k = (c.classes || []).find(q => q.id === kid); if (!x) return null;
    const num = k ? slotNumber(k, key, x, c, r, st) : carNum(x, st.profile?.carNumber), cc = k && ccFor(k, c);
    // A number typed for this class is remembered on the truck for next time.
    if (cc && String(r.numFor?.[kid]?.[key] ?? '').trim() !== '') { const n = normNumber(num); if (n && n !== normNumber(carNum(x))) (classNums[x.id] ||= {})[cc.id] = n; }
    const was = mine?.carsFor?.[kid]?.[key], desk = !other && !String(r.numFor?.[kid]?.[key] ?? '').trim() && deskCar(mine, kid, key, x.id); if (desk) return {...desk, name: x.name};
    return {id: x.id, name: x.name, number: normNumber(num) ?? num, ...truckSnap(x), ...(was?.allowed && was.id === x.id ? {allowed: true} : {})}; };
  Object.keys(counts).forEach(k => { const keys = [...Array.from({length: Number(self[k]) || 0}, (_, t) => `s${t}`), ...(kidCounts[k] || []).flatMap((n, j) => Array.from({length: Number(n) || 0}, (_, t) => `k${j}_${t}`))];
    keys.forEach(key => { const id = r.carsFor?.[k]?.[key] || (key === 's0' ? r.cars?.[k] : ''), x = id ? carOf(id, k, key) : !other && deskCar(mine, k, key, ''); if (x) carsFor[k] = {...(carsFor[k] || {}), [key]: x}; }); });
  return {carsFor, classNums};
}
// The entry this form makes for event c: {entry, nums, classNums, split, ssSnap}, or {err}. r = the form's answers (with
// class choices keyed by c's class ids); mine = the driver's entry there now; usage = everyone else's places in its classes.
// st = the live data it was sent from: the driver may be on another page before it's done.
// Used for this event, and for each other date ticked on the new form (opts.other: no Show & Shine, no rules tick check).
async function prepareEntry(c, r, {mine = null, usage = {}, other = false, kidIds: sameKids = null, st = G.ST} = {}) {
  const bad = err => ({err});
  if (!r.first || !r.last) return bad('Please enter your name.');
  const F = formOf(c), miss = missingAnswers(F, r.answers);
  if (!r.adult || (F.setup && !r.setup) || (F.judge && !r.judge)) return bad('Please answer every question.');
  if (miss.length) return bad('Please answer: ' + miss.join(', '));
  if (String(r.adult).startsWith('No') && !r.age13) return bad('Please certify that you are 13 or older. If you are 12 or under, a parent or guardian needs to register for you.');
  const pick = chosen(c, r), {nk, self, kidCounts, counts} = pick, total = Object.values(counts).reduce((a, n) => a + n, 0);
  if (!total) return bad('Choose at least one class.');
  const kidNames = r.kidConsent ? Array.from({length: nk}, (_, j) => nick(r.kidNames?.[j])) : [];
  // Each named youth driver keeps one id across events (saved with the parent's profile, matched by nickname), so
  // season standings follow the same kid every time. Unnamed youth drivers go by their place in the list.
  const kidIds = sameKids || G.youthIds(nk, kidNames);   // other dates reuse this event's ids, new youth drivers too
  const {carsFor, classNums} = trucksFor(c, r, pick, mine, other, st);
  // Trucks on a class's "not allowed" list can't be registered in it (an organizer can allow one at check-in).
  for (const k of c.classes || []) for (const x of Object.values(carsFor[k.id] || {})) { const f = fitFor(k, ccFor(k, c)), v = fits(x, f);
    if (v.banned) return bad(`${x.name || 'That truck'} can\u2019t be entered in ${k.name}: ${v.why}. Pick another truck for that class. If its model is wrong, fix it in My garage.`);
    if (scaleOn(c, k) && wrongScale(x, f) && !enteredCars(mine, k.id).includes(x.id)) return bad(`${x.name || 'That truck'} can\u2019t be entered in ${k.name}: ${v.why}. Pick another truck for that class. If its scale is wrong, fix it in My garage.`); }
  if (!r.ack) return bad('Please confirm you read the rules.');
  if (!other) { const ssErr = ssCheck(); if (ssErr) return bad(ssErr); }
  const ssSnap = other ? null : ssSnapshot();
  // Car numbers: 1 to 999, and one driver per number in each competition class (first claim wins).
  const nums = await numberCheck(c, counts, self, kidCounts, carsFor, kidIds, kidNames, `${r.first.trim()} ${r.last.trim()}`, st); if (typeof nums === 'string') return bad(nums);
  const answers = cleanAnswers(F, r.answers);
  // After registration closes, an entry keeps its classes, drivers and fee group exactly; only details change.
  const locked = !regFor(c, G.now()).open && mine && !mine.withdrawn;
  const split = locked ? {fit: mine.counts || {}, wait: mine.wait} : splitRequest(counts, c.classes || [], usage, mine?.withdrawn ? {} : mine?.wait || {}, G.now(), mine?.withdrawn ? {} : mine?.counts || {});
  const entry = {uid: G.user.uid, name: `${r.first.trim()} ${r.last.trim()}`, heard: String(answers.heard || ''), prev: answers.prev === 'Yes',
    setup: F.setup ? String(r.setup).startsWith('Yes') : false, judge: F.judge ? r.judge : 'no', adult: locked ? !!mine.adult : r.adult.startsWith('Yes'), young: locked ? Number(mine.young || 0) : nk, self: locked ? (mine.self || self) : self, kidCounts: locked ? (mine.kidCounts || kidCounts) : kidCounts, kidConsent: !!(nk && r.kidConsent), kidNames, kidIds, ...(nk && formAsks(F) ? {kidFirst: Array.from({length: nk}, (_, j) => !!r.kidFirst?.[j])} : {}), carsFor, counts: split.fit, wait: split.wait, ack: true,
    freeAsk: !!(F.freeAsk && r.freeAsk), answers,
    carNumber: String(st.profile?.carNumber || ''), cars: Object.fromEntries(Object.keys(carsFor).filter(k => carsFor[k].s0).map(k => [k, carsFor[k].s0])),
    ts: G.now(), present: mine ? !!mine.present : false, free: mine ? mine.free || 0 : 0, ...(mine?.perkMailed ? {perkMailed: mine.perkMailed} : {}),
    ...(typeof mine?.firstTime === 'boolean' && mine.answers?.prev === answers.prev ? {firstTime: mine.firstTime} : {}),   // what the check-in desk set, until the driver changes their answer
    ...(mine?.payments ? {payments: mine.payments} : {}), ...(mine?.donations ? {donations: mine.donations} : {}),   // organizers' records stay as they are
    form: {cars: r.cars || {}, carsFor: r.carsFor || {}, first: r.first, last: r.last, setup: r.setup, judge: r.judge, adult: r.adult, young: nk, parent: !!nk, self, kidCounts, kidNames, kidConsent: !!(nk && r.kidConsent), counts, ack: true, age13: true, freeAsk: !!r.freeAsk, answers}};
  if (entry.wait === undefined) delete entry.wait;
  // The spots this save adds, so the server knows which ones to move to the waitlist if the class just filled up (src/jobs.js).
  const held = mine && !mine.withdrawn ? mine.counts || {} : {};
  entry.gain = Object.fromEntries(Object.entries(entry.counts).map(([k, n]) => [k, n - (Number(held[k]) || 0)]).filter(([, n]) => n > 0));
  return {entry, nums, classNums, split, ssSnap};
}

// Add-to-calendar buttons for a registration: Google Calendar (one link per day) and an .ics file for Apple and Outlook.
function calButtons(entry) {
  const c = G.ST.c; if (!c || !calEvents(c, entry, G.ST.cid).length) return '';
  const links = googleLinks(c, entry, G.ST.cid, location.origin), ics = icsText(c, {...entry, email: ''}, {cid: G.ST.cid, site: location.origin, method: 'PUBLISH', seq: c.calSeq || 0});
  const fname = String(c.name || 'event').replace(/[^\w ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'event';
  return `<div class="calbtns"><b>Add it to your calendar:</b> ${links.map(l => `<a class="btn sm" href="${G.esc(l.url)}" target="_blank" rel="noopener">Google Calendar${links.length > 1 ? ' \u00b7 ' + G.esc(G.shortDay(l.date)) : ''}</a>`).join(' ')}
    <a class="btn sm" href="data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}" download="${G.esc(fname)}.ics">Apple / Outlook (.ics)</a></div>`;
}
// The calendar changes for drivers when the dates, times, setup days or place change.
const calKey = c => JSON.stringify([c.name, eventDays(c).start || '', eventDays(c).end || '', c.dayStart || '', c.dayEnd || '', ...(c.contestStart ? [c.contestStart] : []), tzOf(c), c.location || '', (c.dates || []).filter(d => /set\s*-?up/i.test(d.label || '')).map(d => d.date)]);
async function calUpdate() {
  const n = (G.ST.entries || []).filter(e => !e.withdrawn).length; if (!n) return;
  const go = await ask({title: 'Update drivers\u2019 calendars?', message: `The date, time or place changed. Send the ${n} registered driver${n === 1 ? '' : 's'} an updated calendar invite by email? Each one counts toward the email plan\u2019s 100 a day.`, ok: 'Send updates', cancel: 'Not now', input: false});
  if (!go) return;
  if (DEMO) return G.toast(`Demo: ${n} updated invite${n === 1 ? '' : 's'} would be emailed.`);
  let from = 0, sent = 0, err = '';
  try { while (from !== null) { const r = await (await fetch('/api/calendar', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: G.ST.cid, idToken: await G.db.idToken(), mode: 'update', from})})).json(); sent += r.sent || 0; err = r.error || ''; from = r.next ?? null; if (err && /limit/.test(err)) break; } }
  catch (x) { err = x.message; }
  G.toast(err ? `Sent ${sent} updated invite${sent === 1 ? '' : 's'}. ${err}` : `Sent ${sent} updated calendar invite${sent === 1 ? '' : 's'}.`);
}

export {reg, register, isMinor, isAdultReg, ccFor, liveNumbers, regRedraw, spotsPill, submitReg, regCheck, calKey, calUpdate};
