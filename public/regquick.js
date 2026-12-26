// The profile-first registration form (an event's "New form" switch, contest.regNew). It asks who is driving once and
// remembers it from the driver's earlier registrations (lib/lastentry.js), then trucks, then this event's classes and
// questions. It fills in the same answers (reg) as the standard form and saves through the same code, so check-in,
// walk-ins and everything after registration don't know the difference, and an event can switch back at any time.
import {formOf, fieldsHTML, missingAnswers} from './forms.js';
import {getMine} from './contacts.js';
import {splitFields, whoFrom, sameClasses, lastWithClasses} from './lib/lastentry.js';
import {quickTruckHTML, saveQuickTruck, carNum} from './profile.js';
import {eventStart, fmtDays, regState} from './lib/regwindow.js';
import {ssRegHTML} from './showshine.js';
import {datesHTML} from './multidate.js';
import {regFor} from './early.js';
let G = {}, H = {};
let Q = {};   // {cid, step: 'who' | 'trucks' | 'classes', hist: null while loading, adding, note, typed}
let COPY = null;   // {cid, from: {contest, entry}}: "use the same answers" for another event
const esc = s => G.esc(s), ST = () => G.ST;
export const quickOn = c => !!c?.regNew;
// g = register.js's own deps; h = its helpers: reg, redraw, radio, minorBox, parentBox, classPicker, totalHTML, perClass, isMinor, saveButton
export function initQuick(g, h) { G = g; H = h;
  document.addEventListener('click', e => { const t = e.target.closest?.('[data-rq]'); if (t) click(t).catch(x => { t.disabled = false; G.toast('Could not save: ' + (x.message || x)); }); });
}

// ---- what we already know ----
// Every event this driver has an entry in, other than this one.
async function loadHist(cid) {
  for (let i = 0; i < 40 && !G.contests(); i++) await new Promise(r => setTimeout(r, 200));
  const uid = G.user.uid, l = await Promise.all((G.contests() || []).filter(c => c.id !== cid).map(async contest => { const entry = await getMine(G.db, contest.id, uid).catch(() => null); return entry && {contest, entry}; }));
  return l.filter(Boolean);
}
const whoMissing = F => { const r = H.reg, once = splitFields(F).once;
  return !r.first?.trim() || !r.last?.trim() ? 'Please enter your first and last name.' : !r.adult ? 'Please say if you\u2019re 18 or older.'
    : H.isMinor() && !r.age13 ? 'Please certify that you are 13 or older. If you are 12 or under, a parent or guardian needs to register for you.'
    : (m => (m.length ? 'Please answer: ' + m.join(', ') : ''))(missingAnswers({fields: once}, r.answers)); };
// Called when register.js starts a fresh form for an event.
export function quickStart() {
  const cid = ST().cid, mine = ST().mine;
  Q = {cid, step: mine ? 'classes' : 'who', hist: null, adding: false, note: ''};
  const mineQ = Q; let late = setTimeout(() => ready([]), 9000);
  const ready = hist => {
    clearTimeout(late); if (Q !== mineQ || Q.hist) return;
    if (ST().cid !== cid || !ST().c) { Q = {}; return; }   // they left while it loaded: it starts again when they come back
    Q.hist = hist;
    if (!ST().mine) {
      const F = formOf(ST().c), who = whoFrom(hist, ST().c, F);
      if (who) { const {answers, ...rest} = who; Object.assign(H.reg, rest); H.reg.answers = {...answers, ...H.reg.answers}; }
      if (COPY?.cid === cid) { const from = COPY.from; COPY = null; fill(from, true); }
      Q.step = who && !whoMissing(F) ? 'classes' : 'who';
    }
    if (ST().tab === 'register' && ST().cid === cid) H.redraw();
  };
  const cars = async () => { for (let i = 0; i < 40 && !ST().cars; i++) await new Promise(r => setTimeout(r, 200)); };   // register.js loads the garage
  Promise.all([loadHist(cid), cars()]).then(([h]) => ready(h), () => ready([]));
}
function fill(from, all) {
  const r = H.reg, F = formOf(ST().c), kids = r.parent ? Number(r.young) || 0 : 0;
  const s = sameClasses(from, ST().c, {cars: ST().cars || [], young: kids, kidNames: r.kidConsent ? r.kidNames || [] : [], perClass: H.perClass(F)});
  Object.assign(r, {self: s.self, kidCounts: s.kidCounts, carsFor: s.carsFor, cars: {}});
  if (all) { if (F.judge && from.entry.judge) r.judge = from.entry.judge; if (F.setup) r.setup = from.entry.form?.setup || (from.entry.setup ? 'Yes, happy to help' : 'No'); }
  Q.note = `Filled in from <b>${esc(from.contest.name)}</b>. Check it, then submit at the bottom.${s.missing.length ? ` This event doesn\u2019t have ${esc(s.missing.join(', '))}.` : ''}`;
}

// ---- the form ----
export function quickHTML({head, mine, wd, locked}) {
  const F = formOf(ST().c), r = H.reg, msg = `<div id="rmsg">${ST().regMsg?.cid === ST().cid ? ST().regMsg.html : ''}</div>`;
  if (Q.cid !== ST().cid) quickStart();   // the event was switched to this form while it was open
  if (!mine && !Q.hist) return `${head}<div class="card"><p class="muted">Getting your details\u2026</p></div>`;
  const {once, each} = splitFields(F);
  if (Q.step === 'who') return `${head}<form id="rf" class="rq" novalidate><h2>Who\u2019s driving?</h2><p class="sub">We\u2019ll remember this for next time.</p>
    <div class="rq2"><div><label class="f" for="rq_f">First name</label><input type="text" id="rq_f" name="first" value="${esc(r.first)}" maxlength="40" autocomplete="given-name"></div>
    <div><label class="f" for="rq_l">Last name</label><input type="text" id="rq_l" name="last" value="${esc(r.last)}" maxlength="40" autocomplete="family-name"></div></div>
    <p class="sub">Signed in as ${esc(G.user.email)}</p>
    <label class="f">Are you 18 or older? (sets your entry fee)</label>${H.radio('adult', ['Yes, 18 or older', 'No, 17 or younger'])}${H.minorBox()}
    ${fieldsHTML({fields: once}, r.answers, esc)}${F.askYoung ? H.parentBox(F) : ''}
    <p><button class="btn pri big" type="submit">${mine || (ST().cars || []).length || Q.skip ? 'Next: your classes' : 'Next: your trucks'}</button></p>${msg}</form>`;
  const kids = r.parent && !H.isMinor() ? Array.from({length: Number(r.young) || 1}, (_, j) => (r.kidConsent && r.kidNames?.[j]?.trim()) || `Youth Driver ${j + 1}`) : [];
  const who = `<div class="card rqwho"><div class="grow"><b>${esc(`${r.first} ${r.last}`)}</b><div class="sub">${H.isMinor() ? '13 to 17' : '18 or older'}${kids.length ? ` \u00b7 with ${esc(kids.join(', '))}` : ''}</div></div><button type="button" class="btn sm" data-rq="who">Edit</button></div>`;
  const cars = ST().cars || [];
  if (Q.step === 'trucks') return `${head}<form id="rf" class="rq" novalidate>${who}<h2>Add a truck</h2><p class="sub">Saved in My garage, so you only do this once.</p>${quickTruckHTML()}
    <p><button class="btn pri big" type="submit">Save truck</button></p><p><button type="button" class="linkbtn" data-rq="skip">Skip, I\u2019ll choose at check-in</button></p>${msg}</form>`;
  const last = !locked && (!mine || wd) && lastWithClasses(Q.hist, ST().c), dflt = ST().profile?.carNumber || '';
  return `${head}<form id="rf" class="rq" novalidate>${who}
    <h2>Your trucks</h2><div class="rqtrucks">${cars.map(x => `<span class="pill">${carNum(x, dflt) ? '#' + esc(carNum(x, dflt)) + ' ' : ''}${esc(x.name)}</span>`).join(' ') || '<span class="sub">None yet. You can choose at check-in.</span>'}</div>
    ${locked ? '' : Q.adding ? `<div class="card">${quickTruckHTML()}<div class="row" style="margin-top:12px"><button type="button" class="btn pri" data-rq="truck">Save truck</button><button type="button" class="btn" data-rq="noadd">Cancel</button></div></div>` : '<p><button type="button" class="btn sm" data-rq="add">+ Add a truck</button></p>'}
    ${datesHTML()}<h2>Classes</h2>${Q.note ? `<div class="good">${Q.note}</div>` : last ? `<p><button type="button" class="btn" data-rq="same">Same as last time (${esc(last.contest.name)})</button></p>` : ''}
    ${F.classIntro ? `<p class="sub">${esc(F.classIntro)}</p>` : ''}<div id="regcls">${H.classPicker(F)}</div><div class="regtot" id="regtot">${H.totalHTML()}</div>
    ${ssRegHTML(cars)}${each.length || F.setup || F.judge || (F.freeAsk && F.freeAskLabel) ? '<h2>For this event</h2>' : ''}
    ${F.judge ? `<label class="f">${esc(F.judgeLabel)}</label>${H.radio('judge', [['confident', 'Yes, I feel confident judging'], ['learn', 'I haven\u2019t judged before but I\u2019m willing to learn'], ['no', 'No']])}` : ''}
    ${F.setup ? `<label class="f">${esc(F.setupLabel)}</label>${H.radio('setup', ['Yes, happy to help', 'No'])}` : ''}
    ${F.freeAsk && F.freeAskLabel ? `<label class="f"><input type="checkbox" name="freeAsk" ${r.freeAsk ? 'checked' : ''}> ${esc(F.freeAskLabel)}</label>` : ''}
    ${fieldsHTML({fields: each}, r.answers, esc)}
    <label class="f"><input type="checkbox" name="ack" ${r.ack ? 'checked' : ''}> I have read the rules for the classes I chose.</label>
    ${H.saveButton(mine, wd)}
    ${mine && !wd ? (mine.present ? '<p class="sub">You\u2019re checked in. To withdraw now, see the check-in table.</p>' : '<p><button type="button" class="btn warn" data-a="withdraw">Withdraw from this event</button></p>') : ''}${msg}<div id="rqnext"></div></form>`;
}
const go = step => { Q.step = step; H.redraw(); document.getElementById('rf')?.scrollIntoView({block: 'start'}); };
const say = t => { const m = document.getElementById('rmsg'); if (m) { m.innerHTML = `<div class="note" role="alert">${esc(t)}</div>`; m.scrollIntoView({behavior: 'smooth', block: 'center'}); } };
// The form's submit button. True when it only moved between steps, so nothing is saved yet.
export function quickSubmit() {
  const miss = whoMissing(formOf(ST().c));
  if (Q.step === 'who') { if (miss) say(miss); else go(!ST().mine && ST().cars && !ST().cars.length && !Q.skip ? 'trucks' : 'classes'); return true; }
  if (Q.step === 'trucks') { addTruck().catch(x => say('Could not save: ' + (x.message || x))); return true; }
  if (miss) { go('who'); say(miss); return true; }
  return false;
}
async function addTruck() {
  if (Q.saving) return; Q.saving = true;
  try { const x = await saveQuickTruck(G.user.uid); if (x.err) return G.toast(x.err); ST().cars = [...(ST().cars || []), x.car]; Q.adding = false; G.toast(`${x.car.name} is in your garage.`); if (Q.step === 'trucks') go('classes'); else H.redraw(); }
  finally { Q.saving = false; }
}
async function click(t) {
  const a = t.dataset.rq;
  if (a === 'who') return go('who');
  if (a === 'skip') { Q.skip = true; return go('classes'); }
  if (a === 'add' || a === 'noadd') { Q.adding = a === 'add'; H.redraw(); if (Q.adding) document.getElementById('cf_name')?.scrollIntoView({block: 'center'}); return; }
  if (a === 'truck') return addTruck();
  if (a === 'same') { const l = lastWithClasses(Q.hist, ST().c); if (l) fill(l, false); return H.redraw(); }
  if (a === 'next') { COPY = {cid: t.dataset.cid, from: {contest: ST().c, entry: ST().mine}}; H.reg.init = false; location.hash = `#/c/${t.dataset.cid}/register`; }
}
// Other open events of this competition with the new form that they haven't entered: one tap brings these answers along.
export async function quickNext() {
  const cid = ST().cid, c = ST().c, mine = ST().mine; if (!mine || mine.withdrawn || !c.compId || !document.getElementById('rqnext')) return;
  const l = (G.contests() || []).filter(x => x.id !== cid && x.compId === c.compId && quickOn(x) && x.published && regFor(x, G.now()).open).sort((a, b) => eventStart(a).localeCompare(eventStart(b))).slice(0, 6);
  const has = await Promise.all(l.map(x => G.db.get(`contests/${x.id}/entries/${G.user.uid}`).then(e => !!e && !e.withdrawn, () => true))), el = document.getElementById('rqnext');
  if (!el || ST().cid !== cid) return; const open = l.filter((x, i) => !has[i]);
  el.innerHTML = open.length ? `<div class="card"><h3>Coming to another one?</h3><p class="sub">We\u2019ll fill in the same answers. You check them and submit.</p>${open.map(x => `<p><button type="button" class="btn" data-rq="next" data-cid="${esc(x.id)}">Register for ${esc(x.name)}</button>${x.name.includes(eventStart(x).slice(0, 4)) ? '' : ` <span class="sub">${esc(fmtDays(x))}</span>`}</p>`).join('')}</div>` : '';
}
