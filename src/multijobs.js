// Multi-date registration jobs, run by the every-10-minutes cron after regjobs.js, with what is left of its budget.
//  1. Returning drivers: before an event's early window (contest.regEarlyFrom), everyone who checked in at an earlier
//     event of the competition is added to returning/{compId}~{email}, which lets them register early.
//  2. Requests (contests/{id}/requests/{uid}, saved by drivers for a date that wasn't open yet) become entries when it
//     opens: returning drivers' at the early window, everyone's at the general opening, oldest request first, so earlier
//     requests get the spots and waitlist places first. Trucks are read from the garage again at that moment.
//  3. Whole-series sign-ups (seriesSubs): a date added to the series later gets an entry (or a request, if it isn't open).
// Each driver gets one email per run for everything done for them, never one per date.
import {listDocs, patchDoc, commit, queryEq, getDoc} from './gfs.js';
import {listEntries} from './contacts.js';
import {splitAnswers, joinAnswers} from '../public/lib/contacts.js';
import {truckSnap} from '../public/lib/fit.js';
import {regState, eventStart, fmtDays, fmtWhen} from '../public/lib/regwindow.js';
import {classUsage, splitRequest, honestWaits} from '../public/lib/waitlist.js';
import {mapChoices, formKey} from '../public/lib/multidate.js';
import {totals} from '../public/lib/youth.js';
import {formOf} from '../public/forms.js';
import {liveOnly} from '../public/lib/practice.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const AHEAD = 864e5;           // the returning list is made up to a day before the early window
const PAST = 12;               // earlier events read for check-in records
const STAFF = ['payments', 'donations', 'perkMailed', 'present', 'free', 'withdrawn', 'id', '_updateTime', 'email'];   // the email goes to contacts/, not in the entry
// The entry, with the email and form answers in the driver's contact record.
const entryOps = (cid, uid, email, full, now, old = null) => { const {entry, answers} = splitAnswers(full);
  return [{set: `contests/${cid}/entries/${uid}`, data: entry, updateTime: old?._updateTime || ''}, {patch: `contests/${cid}/contacts/${uid}`, data: {...(email ? {email} : {}), answers, at: now}}]; };

// Something was saved between reading and writing: nothing was written, so read again.
const changed = e => /FAILED_PRECONDITION|ALREADY_EXISTS|NOT_FOUND|ABORTED|Firestore 409/.test(e?.message || '');

// ---- pure parts (tested in Node) ----
// The entry a request becomes: the event's classes now, the driver's garage now (a truck that's gone is left blank),
// and the spots left (oldest request first). old = an earlier withdrawn entry of theirs (organizers' records kept).
export function entryFromRequest(c, req, others, cars, now, old = null) {
  const e = {...req.entry}, notes = [], ids = new Set((c.classes || []).map(k => k.id));
  STAFF.forEach(k => delete e[k]);
  const keep = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => ids.has(k)));
  e.self = keep(e.self); e.kidCounts = keep(e.kidCounts);
  const gone = (e.form?.counts ? Object.keys(e.form.counts) : Object.keys(req.entry.counts || {})).filter(k => !ids.has(k));
  if (gone.length) notes.push('A class you asked for isn\u2019t running at this date any more.');
  const carsFor = {};
  Object.entries(keep(e.carsFor)).forEach(([k, m]) => Object.entries(m || {}).forEach(([key, x]) => {
    const t = (cars || []).find(q => q.id === x?.id);
    if (t) (carsFor[k] ||= {})[key] = {...x, name: t.name || x.name, ...truckSnap(t)};
    else if (x?.id) notes.push(`${x.name || 'A truck'} isn\u2019t in your garage any more, so pick a truck for ${esc((c.classes.find(q => q.id === k) || {}).name || 'that class')} before check-in.`);
  }));
  e.carsFor = carsFor; e.cars = Object.fromEntries(Object.entries(carsFor).filter(([, m]) => m.s0).map(([k, m]) => [k, m.s0]));
  const want = totals(e.self, e.kidCounts, Number(e.young) || 0), split = splitRequest(want, c.classes || [], classUsage(others, c.classes || []), {}, Number(req.ts) || now, {});
  Object.assign(e, {counts: split.fit, ts: now, present: false, free: 0, fromRequest: Number(req.ts) || now});
  if (split.wait && Object.keys(split.wait).length) e.wait = split.wait; else delete e.wait;
  if (old?.payments) e.payments = old.payments; if (old?.donations) e.donations = old.donations;
  return {entry: e, notes, waited: Object.keys(split.wait || {}).map(k => (c.classes.find(q => q.id === k) || {}).name).filter(Boolean)};
}
// The entry (as wanted, before spots) for a series date added later, from the driver's entry at another date of the
// series. null when the new date runs none of their classes.
export function entryForNewDate(from, to, tmpl, now) {
  const m = mapChoices(from, to, {self: tmpl.self, kidCounts: tmpl.kidCounts, carsFor: tmpl.carsFor, cars: tmpl.cars});
  if (!Object.keys(m.self).length && !Object.keys(m.kidCounts).length) return null;
  // A truck an organizer allowed was allowed at that event only.
  Object.values(m.carsFor).forEach(o => Object.entries(o).forEach(([key, x]) => { const {allowed, ...rest} = x || {}; o[key] = rest; }));
  const e = {...tmpl}; STAFF.forEach(k => delete e[k]); delete e.wait;
  Object.assign(e, {self: m.self, kidCounts: m.kidCounts, carsFor: m.carsFor, cars: Object.fromEntries(Object.entries(m.carsFor).filter(([, x]) => x.s0).map(([k, x]) => [k, x.s0])),
    counts: totals(m.self, m.kidCounts, Number(tmpl.young) || 0), present: false, free: 0, ts: now, autoAdded: now});
  if (e.form) e.form = {...e.form, self: m.self, kidCounts: m.kidCounts, counts: e.counts, carsFor: {}, cars: {}};
  return {entry: e, missing: m.missing};
}
export function personEmail(p, site) {
  const first = esc(String(p.name || '').split(' ')[0] || 'there');
  return `<div style="font-family:system-ui,sans-serif;max-width:600px"><h2>${p.items.length === 1 ? esc(p.items[0].title) : 'Your registration update'}</h2><p>Hi ${first},</p>
  ${p.items.map(it => `${p.items.length > 1 ? `<h3 style="margin-bottom:0">${esc(it.title)}</h3>` : ''}<p>${it.html}</p><p><a href="${site}/#/c/${it.cid}/register" style="display:inline-block;background:#c4501b;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">See this date</a></p>`).join('')}
  <p>Entry fees for each date are collected at that date\u2019s check-in. To skip a date, open My registrations on the competition page${p.compId ? `: ${site}/#/k/${p.compId}` : ''}.</p></div>`;
}

const saved = e => Date.parse(e._updateTime) || 0;
// The entries just made can put a class over its limit, when drivers registering by hand took spots in the same moment.
// Same rule as for them (settleSpots in jobs.js): whoever was saved last waits, so spots saved after these are left for those
// drivers' own call to settle, and the rest come off these entries, newest request first. ids = the entries made, oldest
// request first. Returns {entries: all as they are now, moved: {id: names of classes now waited for}}.
async function settleRequests(env, c, ids, use) {
  const entries = await listDocs(env, `contests/${c.id}/entries`), mine = ids.map(id => entries.find(e => e.id === id)).filter(Boolean), moved = {}, todo = new Map();
  const at = Math.max(0, ...mine.map(saved)), later = entries.filter(e => !ids.includes(e.id) && e.gain && !e.present && saved(e) > at), u = classUsage(entries.filter(e => !e.withdrawn), c.classes || []);
  for (const k of c.classes || []) {
    let over = Number(k.limit) ? u[k.id].used - k.limit - later.reduce((a, e) => a + Math.min(Number(e.gain[k.id]) || 0, Number(e.counts?.[k.id]) || 0), 0) : 0;
    for (const e of [...mine].reverse()) {
      const n = Math.min(over, Number(e.counts?.[k.id]) || 0); if (n <= 0) continue;
      const x = todo.get(e) || {counts: {...e.counts}, wait: {...(e.wait || {})}}; todo.set(e, x); over -= n;
      if (x.counts[k.id] > n) x.counts[k.id] -= n; else delete x.counts[k.id];
      x.wait[k.id] = {n: (Number(x.wait[k.id]?.n) || 0) + n, ts: x.wait[k.id]?.ts || Number(e.fromRequest) || at}; (moved[e.id] ||= []).push(k.name);
    }
  }
  for (const [e, x] of todo) { use(1); try { await patchDoc(env, `contests/${c.id}/entries/${e.id}`, x, {updateTime: e._updateTime}); Object.assign(e, x); } catch (err) { delete moved[e.id]; } }   // they changed it meanwhile: their own save settles it
  return {entries, moved};
}

// ---- the job ----
export async function multiTick(env, now = Date.now(), budget = {left: 40}, cs = null) {
  const site = env.SITE_URL || 'https://events.minirockrumble.com', out = {returning: 0, converted: 0, added: 0, mailed: 0};
  const use = n => { budget.left -= n; return budget.left >= 0; }, mail = {};
  const tell = (uid, email, name, compId, item) => { if (!email) return; (mail[uid] ||= {email, name, compId, items: []}).items.push(item); };
  if (!cs) { if (!use(1)) return out; cs = liveOnly(await listDocs(env, 'contests')); }
  const auto = cs.filter(c => c.regMode === 'auto' && c.published && Number(c.regFrom) > 0);

  // 1. Returning drivers, from check-in records.
  for (const c of auto) {
    const ef = Number(c.regEarlyFrom) || 0;
    if (!ef || !c.compId || now >= c.regFrom || now < ef - AHEAD || c.returningAt === ef) continue;
    const past = cs.filter(x => x.compId === c.compId && x.id !== c.id && eventStart(x) && eventStart(x) < eventStart(c)).sort((a, b) => eventStart(b).localeCompare(eventStart(a))).slice(0, PAST);
    if (!use(2 * past.length + 3)) break;
    const have = new Set((await queryEq(env, 'returning', 'compId', c.compId)).map(d => String(d.email).toLowerCase())), add = {};
    for (const x of past) for (const e of await listEntries(env, x.id)) { const m = String(e.email || '').toLowerCase(); if (e.present && m && !have.has(m)) add[m] = e.name || ''; }
    await commit(env, Object.entries(add).slice(0, 450).map(([email, name]) => ({set: `returning/${c.compId}~${email}`, data: {compId: c.compId, email, name, source: 'checkin', at: now}})));
    await patchDoc(env, `contests/${c.id}`, {returningAt: ef}); c.returningAt = ef; out.returning += Object.keys(add).length;
  }

  // 2. Requests become entries.
  for (const c of auto) {
    const s = regState(c, now), ef = Number(c.regEarlyFrom) || 0, general = now >= c.regFrom;
    if (c.requestsDone === c.regFrom || s.why === 'ended' || s.why === 'closed' || (!general && !(ef && now >= ef))) continue;
    // Drivers register by hand at the same moment, so nothing they save meanwhile may be replaced: everything is written
    // only if it hasn't changed since it was read, or else it's all read again.
    let ret = null; const garage = {};
    for (let go = 0; go < 3; go++) {
      if (!use(2)) return out;
      const reqs = (await listDocs(env, `contests/${c.id}/requests`)).sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0));
      let ok = reqs;
      if (!general) { if (!ret) { if (!use(1)) return out; ret = new Set((await queryEq(env, 'returning', 'compId', c.compId)).map(d => String(d.email).toLowerCase())); } ok = reqs.filter(r => ret.has(String(r.email).toLowerCase())); }
      if (!ok.length) { if (general) await patchDoc(env, `contests/${c.id}`, {requestsDone: c.regFrom}); break; }
      const entries = await listDocs(env, `contests/${c.id}/entries`), ops = [], made = [], news = []; let done = 0;
      for (const r of ok) {
        const old = entries.find(e => e.id === r.id), drop = {del: `contests/${c.id}/requests/${r.id}`, updateTime: r._updateTime};
        if (old && !old.withdrawn) { ops.push(drop); done++; continue; }
        if (!garage[r.id]) { if (!use(2)) break; garage[r.id] = await listDocs(env, `profiles/${r.id}/cars`).catch(() => []); }   // the garage read, and a share of the write and the email
        const {entry, notes, waited} = entryFromRequest(c, r, entries.filter(e => e.id !== r.id && !e.withdrawn), garage[r.id], now, old);
        if (!Object.keys(entry.counts).length && !entry.wait) { ops.push(drop); news.push([r, null]); done++; continue; }
        ops.push(...entryOps(c.id, r.id, r.email, entry, now, old), drop);
        made.push(r.id); news.push([r, {notes, waited}]); done++;
        if (old) Object.assign(old, entry, {withdrawn: false}); else entries.push({id: r.id, ...entry});
      }
      if (!ops.length || !use(4)) break;
      try { await commit(env, ops); } catch (e) { if (changed(e)) continue; throw e; }
      out.converted += made.length;
      const {entries: after, moved} = await settleRequests(env, c, made, use);
      for (const [r, x] of news) {
        if (!x) { tell(r.id, r.email, r.name, c.compId, {cid: c.id, title: `${c.name}: we couldn\u2019t enter you`, html: `Registration for <b>${esc(c.name)}</b> is open, but it doesn\u2019t run the classes you asked for any more. Please register on the event page.`}); continue; }
        const {notes} = x, waited = [...new Set([...x.waited, ...(moved[r.id] || [])])];
        tell(r.id, r.email, r.name, c.compId, {cid: c.id, title: `You\u2019re in: ${c.name}`, html: `Registration for <b>${esc(c.name)}</b>${c.start ? ` (${esc(fmtDays(c))})` : ''} just opened${!general ? ' for returning drivers' : ''}, and you\u2019re entered as you asked.${waited.length ? ` ${esc(waited.join(', '))} ${waited.length > 1 ? 'were' : 'was'} full, so you\u2019re on the waitlist there and will be moved in automatically if a spot opens.` : ''}${notes.length ? ' ' + notes.join(' ') : ''} You can check or change your entry until registration closes.`});
      }
      const list = honestWaits(after, (await getDoc(env, `contests/${c.id}/live/classes`))?.use, saved);
      const u = classUsage(list.filter(e => !e.withdrawn), c.classes || []); Object.values(u).forEach(x => { x.line = x.line.map(w => ({id: w.id, n: w.n, ts: w.ts})); });
      await patchDoc(env, `contests/${c.id}/live/classes`, {use: u, at: now});
      if (general && done === reqs.length) await patchDoc(env, `contests/${c.id}`, {requestsDone: c.regFrom}).catch(() => {});
      break;
    }
  }

  // 3. New dates for whole-series sign-ups.
  if (use(1)) {
    const subs = await listDocs(env, 'seriesSubs').catch(() => []);
    for (const sub of subs) {
      const seen = new Set(sub.seen || []), from = cs.find(x => x.id === sub.fromCid);
      const fresh = cs.filter(x => x.compId === sub.compId && x.seriesId === sub.seriesId && x.published && !seen.has(x.id) && !['ended', 'closed'].includes(regState(x, now).why));
      if (!fresh.length) continue;
      if (!use(2)) break;
      const tmpl = from && joinAnswers(...await Promise.all(['entries', 'contacts'].map(x => getDoc(env, `contests/${from.id}/${x}/${sub.uid}`))));
      for (const x of fresh) {
        if (!use(4)) break;
        seen.add(x.id);
        const has = await getDoc(env, `contests/${x.id}/entries/${sub.uid}`) || await getDoc(env, `contests/${x.id}/requests/${sub.uid}`);
        if (has && !has.withdrawn) continue;
        const same = from && x.regNew && formKey(formOf(x)) === formKey(formOf(from)), made = same && tmpl && !tmpl.withdrawn ? entryForNewDate(from, x, tmpl, now) : null;
        const title = `New date added: ${x.name}`;
        if (!made) { tell(sub.uid, sub.email, sub.name, sub.compId, {cid: x.id, title, html: `<b>${esc(x.name)}</b>${x.start ? ` (${esc(fmtDays(x))})` : ''} was added to the series you signed up for. It asks different questions or runs other classes, so please register for it on its page if you\u2019d like to come.`}); continue; }
        const st = regState(x, now);
        if (st.open) {
          const others = (await listDocs(env, `contests/${x.id}/entries`)).filter(e => e.id !== sub.uid && !e.withdrawn);
          const {entry, waited} = entryFromRequest(x, {id: sub.uid, ts: now, entry: made.entry}, others, null, now, has);
          entry.carsFor = made.entry.carsFor; entry.cars = made.entry.cars;   // just copied from their entry, still current
          try { await commit(env, entryOps(x.id, sub.uid, sub.email, entry, now, has)); } catch (e) { if (changed(e)) continue; throw e; }   // they registered for it themselves meanwhile
          tell(sub.uid, sub.email, sub.name, sub.compId, {cid: x.id, title, html: `<b>${esc(x.name)}</b>${x.start ? ` (${esc(fmtDays(x))})` : ''} was added to the series you signed up for, so we entered you with the same classes.${waited.length ? ` ${esc(waited.join(', '))} ${waited.length > 1 ? 'are' : 'is'} full, so you\u2019re on the waitlist there.` : ''} Can\u2019t make it? Skip it, and the spot goes to someone else.`});
        } else {
          await commit(env, [{set: `contests/${x.id}/requests/${sub.uid}`, data: {uid: sub.uid, email: sub.email, name: made.entry.name || sub.name || '', ts: now, fromCid: from.id, entry: made.entry}}]);
          tell(sub.uid, sub.email, sub.name, sub.compId, {cid: x.id, title, html: `<b>${esc(x.name)}</b>${x.start ? ` (${esc(fmtDays(x))})` : ''} was added to the series you signed up for. Registration opens ${esc(fmtWhen(st.from, st.tz))}, and you\u2019ll be entered with the same classes then. Can\u2019t make it? Skip it any time before.`});
        }
        out.added++;
      }
      await patchDoc(env, `seriesSubs/${sub.id}`, {seen: [...seen].slice(-80)}).catch(() => {});
    }
  }

  // One email per driver for everything above.
  const people = Object.values(mail);
  if (people.length && env.RESEND_API_KEY && env.MAIL_FROM) for (let i = 0; i < people.length; i += 100) {
    if (!use(1)) break;
    const msgs = people.slice(i, i + 100).map(p => ({from: env.MAIL_FROM, to: [p.email], subject: (p.items.length === 1 ? p.items[0].title : `Your registration: ${p.items.length} updates`).slice(0, 200), html: personEmail(p, site)}));
    const r = await fetch('https://api.resend.com/emails/batch', {method: 'POST', headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'}, body: JSON.stringify(msgs)});
    if (r.ok) out.mailed += msgs.length;
  }
  return out;
}
