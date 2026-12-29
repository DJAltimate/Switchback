// The new form's "Which dates?" box: register for several dates of a season at once, or the whole series.
// Each ticked date that is open gets its own ordinary entry, built by register.js from the same answers (classes moved
// to that date's classes); a date that isn't open yet gets a request (contests/{id}/requests/{uid}) that becomes an
// entry when it opens. "Whole series" also saves seriesSubs/{compId~seriesId~uid}, so dates added later are added too.
// Fees are shown per date only, never added up across dates.
import {formOf} from './forms.js';
import {regState, eventStart, fmtDays, fmtWhen} from './lib/regwindow.js';
import {contestSeasonId, contestSeriesId, seriesById} from './orgs.js';
import {regFor} from './early.js';
import {saveWithEmail} from './contacts.js';
import {dateChoices, mapChoices, startPicked, subId} from './lib/multidate.js';
let G = {}, H = {};
let D = {};   // {cid, list: null while loading, have: {cid: 'entry' | 'request'}, picked: Set, whole, wasWhole}
const esc = s => G.esc(s), ST = () => G.ST, quickOn = c => !!c?.regNew;
// g = register.js's deps; h = {prepareEntry, claimNumbers, saveTruckNumbers}
export function initDates(g, h) { G = g; H = h;
  document.addEventListener('change', e => { const t = e.target;
    if (t.matches?.('[data-mdate]')) { t.checked ? D.picked.add(t.dataset.mdate) : D.picked.delete(t.dataset.mdate); if (!t.checked && D.list.find(x => x.c.id === t.dataset.mdate)?.group === 'series') D.whole = false; draw(); }
    else if (t.matches?.('[data-mwhole]')) { D.whole = t.checked; const s = startPicked(D.list, true); D.list.forEach(x => { if (x.group === 'series' && !D.have[x.c.id] && s.has(x.c.id)) t.checked ? D.picked.add(x.c.id) : D.picked.delete(x.c.id); }); draw(); }
  });
}
const choices = c => c.practice ? [] : dateChoices(c, G.contests() || [], {seasonOf: contestSeasonId, seriesOf: contestSeriesId, state: x => regFor(x, G.now()), quick: quickOn, form: formOf, startOf: eventStart});

// The box, in the new form's classes step (only for someone who isn't registered for this date yet).
export function datesHTML() {
  const c = ST().c; if (!c?.compId || (ST().mine && !ST().mine.withdrawn)) return '';
  if (D.cid !== c.id) load(c);
  return `<div id="rqdates">${D.list ? boxHTML() : ''}</div>`;
}
async function load(c) {
  D = {cid: c.id, list: null, have: {}, picked: new Set(), whole: false};
  const mine = D, list = choices(c), uid = G.user.uid, sid = contestSeriesId(c);
  const got = await Promise.all(list.map(async x => {
    const e = await G.db.get(`contests/${x.c.id}/entries/${uid}`).catch(() => null); if (e && !e.withdrawn) return 'entry';
    const q = x.kind === 'request' ? await G.db.get(`contests/${x.c.id}/requests/${uid}`).catch(() => null) : null; return q ? 'request' : '';
  }));
  const sub = sid ? await G.db.get('seriesSubs/' + subId(c.compId, sid, uid)).catch(() => null) : null;
  if (D !== mine) return;
  list.forEach((x, i) => { if (got[i]) D.have[x.c.id] = got[i]; });
  Object.assign(D, {list, whole: !!sub, wasWhole: !!sub});
  draw();
}
function draw() { const el = document.getElementById('rqdates'); if (el && D.list) el.innerHTML = boxHTML(); }
const when = x => x.kind === 'request' ? `opens ${fmtWhen(x.from, regState(x.c).tz).replace(/:00 /, ' ')}` : 'open';
function row(x) {
  const id = x.c.id, have = D.have[id], days = esc(fmtDays(x.c));
  const pill = have === 'entry' ? '<span class="pill">registered</span>' : have === 'request' ? '<span class="pill w">requested</span>'
    : x.kind === 'own' ? `<a class="sub" href="#/c/${esc(id)}/register">has its own form</a>` : `<span class="pill${x.kind === 'request' ? ' w' : ''}">${esc(when(x))}</span>`;
  const can = !have && x.kind !== 'own';
  return `<label class="mdrow${can ? '' : ' off'}"><input type="checkbox" data-mdate="${esc(id)}" ${can ? '' : 'disabled'} ${have || D.picked.has(id) ? 'checked' : ''}>
    <span class="grow"><b>${esc(x.c.name)}</b>${days && !x.c.name.includes(days) ? `<br><span class="sub">${days}</span>` : ''}</span>${pill}</label>`;
}
function boxHTML() {
  const c = ST().c, l = D.list; if (!l.length) return '';
  const ser = l.filter(x => x.group === 'series'), rest = l.filter(x => x.group === 'season'), s = seriesById(contestSeriesId(c))?.series;
  const n = 1 + ser.length, req = [...D.picked].some(id => l.find(x => x.c.id === id)?.kind === 'request');
  return `<div class="card mdates"><h2>Which dates?</h2><p class="sub">Tick every date you\u2019re coming to. The same classes and trucks are used on each date. Each date is paid at its own check-in.</p>
    ${s && ser.length ? `<label class="mdwhole"><input type="checkbox" data-mwhole ${D.whole ? 'checked' : ''}> <span><b>Whole ${esc(s.name)}</b> <span class="sub">(${n} dates)</span><br><span class="sub">Ticks every date of the series, including dates added later. You can still skip a date afterwards.</span></span></label>` : ''}
    <label class="mdrow off"><input type="checkbox" checked disabled><span class="grow"><b>${esc(c.name)}</b><br><span class="sub">This date</span></span></label>
    ${ser.map(row).join('')}${rest.length ? `<div class="sub mdhead">Other events this season</div>${rest.map(row).join('')}` : ''}
    ${req ? '<p class="sub">Dates that aren\u2019t open yet are saved as requests. You\u2019re entered automatically when each one opens, and we\u2019ll email you.</p>' : ''}</div>`;
}

// Before saving: an entry (or request) for each other ticked date, or a message saying what's wrong. null = none ticked.
// st = the event's live data when they pressed Submit: they may be on another page before this is done.
export async function moreDatesCheck(r, entry, st) {
  const c = st.c, box = D; if (!D.list || D.cid !== c.id) return null;
  const pick = D.list.filter(x => D.picked.has(x.c.id) && !D.have[x.c.id] && x.kind !== 'own');
  const whole = D.whole && !D.wasWhole && contestSeriesId(c);
  if (!pick.length && !whole) return null;
  const items = [];
  for (const x of pick) {
    const m = mapChoices(c, x.c, r), {missing, ...cls} = m;
    if (!Object.keys(cls.self).length && !Object.keys(cls.kidCounts).length) return `${x.c.name} doesn\u2019t run the classes you picked. Untick it, or register for it on its own page.`;
    const mine = await G.db.get(`contests/${x.c.id}/entries/${G.user.uid}`).catch(() => null);
    const use = x.kind === 'open' ? (await G.db.get(`contests/${x.c.id}/live/classes`).catch(() => null))?.use || {} : {};
    const p = await H.prepareEntry(x.c, {...r, ...cls}, {mine, usage: use, other: true, kidIds: entry.kidIds, st});
    if (p.err) return `${x.c.name}: ${p.err}`;
    items.push({c: x.c, kind: x.kind, p, missing});
  }
  return {items, whole, c, box};
}
// Saves them. Returns {cids: every date for the combined email, entered: dates entered now, lost: car numbers someone else
// got first, html: what to tell them}. The driver may open another page meanwhile, so it uses the event and box they
// registered from (c, box), not what's on screen. A date that can't be saved is named in html; it never stops the others.
export async function moreDatesSave(more) {
  const {c, box} = more, uid = G.user.uid, entered = [], asked = [], lost = [];
  const claim = (it, nums) => Promise.race([H.claimNumbers(it.c, nums).then(l => { lost.push(...l); }, () => {}), new Promise(r => setTimeout(r, 6000))]);
  const one = async it => {
    const {entry, nums, classNums, split} = it.p; let line;
    if (it.kind === 'open') {
      await saveWithEmail(G.db, it.c.id, uid, G.user.email, `contests/${it.c.id}/entries/${uid}`, entry, true, 'patient'); entered.push(it.c.id); box.have[it.c.id] = 'entry';
      H.saveTruckNumbers(classNums);
      const [now] = await Promise.all([H.takeSpots(it.c.id), claim(it, nums)]), w = Object.keys(now?.wait || split.wait || {}).map(k => it.c.classes.find(x => x.id === k)?.name).filter(Boolean);
      line = `<li><b>${esc(it.c.name)}</b>: you\u2019re in${w.length ? `, waitlisted in ${esc(w.join(', '))}` : ''}.`;
    } else {
      await G.db.set(`contests/${it.c.id}/requests/${uid}`, {uid, email: G.user.email, name: entry.name, ts: Date.now(), fromCid: c.id, entry}, false); asked.push(it.c.id); box.have[it.c.id] = 'request';
      await claim(it, nums);   // car numbers are the competition's, so they're held from now
      line = `<li><b>${esc(it.c.name)}</b>: requested. You\u2019ll be entered when registration opens.`;
    }
    return line + (it.missing.length ? ` It doesn\u2019t run ${esc(it.missing.join(', '))}.` : '') + '</li>';
  };
  const lines = await Promise.all(more.items.map(it => one(it).catch(() => `<li><b>${esc(it.c.name)}: not saved.</b> Please <a href="#/c/${esc(it.c.id)}/register">register for it on its own page</a>.</li>`)));
  if (more.whole) try {
    const sid = contestSeriesId(c);
    await G.db.set('seriesSubs/' + subId(c.compId, sid, uid), {uid, email: G.user.email, name: more.items[0]?.p.entry.name || '', compId: c.compId, seriesId: sid, seasonId: contestSeasonId(c), fromCid: c.id, ts: Date.now(),
      seen: (G.contests() || []).filter(x => x.compId === c.compId && contestSeriesId(x) === sid).map(x => x.id).slice(0, 60)}, false);   // dates after these are added by the server
    box.wasWhole = true; lines.push('<li>You\u2019re signed up for the whole series. If a date is added, we\u2019ll add you and email you so you can skip it.</li>');
  } catch (e) { lines.push('<li><b>The whole-series sign-up wasn\u2019t saved</b>, so dates added later won\u2019t be added for you.</li>'); }
  if (D === box) draw();
  return {cids: [...entered, ...asked], entered, lost, html: lines.length ? `<p><b>Your other dates:</b></p><ul>${lines.join('')}</ul><p class="sub">See or skip any date under My registrations on the <a href="#/k/${esc(c.compId)}">competition page</a>.</p>` : ''};
}
