// The signed-in person's events with their entry and final results: what My garage and all its tabs are built from.
// Reads are shared: tabs that open within a few seconds of each other, or a redraw while a read is still running, use
// the same answer instead of asking the database again for every event.
import {eventStart} from './lib/regwindow.js';
import {myLinks} from './walklinks.js';
let G = {}, C = {uid: '', reads: new Map(), since: 0, loaded: false};
export function initMyEvents(deps) { G = deps; }
const FRESH = 4000, STUCK = 10000;   // ms an answer is reused; ms before a read that never answers is tried again

// One read, kept under this account's key. A failed read is never kept.
export function sharedRead(uid, key, fn, fresh = FRESH) {
  if (C.uid !== uid) C = {uid, reads: new Map(), since: 0, loaded: false};
  const {reads} = C, had = reads.get(key), t = Date.now();
  if (had && (had.began >= C.since || fresh > FRESH) && (had.done ? t - had.done < fresh : t - had.began < STUCK)) return had.p;
  const r = {began: t, done: 0}; reads.set(key, r);
  r.p = fn().then(v => { r.done = Date.now(); return v; }, e => { if (reads.get(key) === r) reads.delete(key); throw e; });
  return r.p;
}
export function forgetEvents() { C = {uid: '', reads: new Map(), since: 0, loaded: false}; }
// Opening a page checks everything again, so it never settles on an answer from before. Until something has loaded there
// is nothing to show meanwhile, so then a new page waits for the reads already under way instead of starting over.
export function newVisit() { if (C.loaded) C.since = Date.now(); }

// Every event a person registered for, with their entry and its final results.
// judged = also the events they only judged. The list's `missed` is true when something didn't load.
export async function enteredEvents(uid, judged = false) {
  let missed = false; const read = (key, fn) => sharedRead(uid, key, fn).catch(() => { missed = true; return null; });
  // Events raced as a walk-in, before they had an account, that an organizer has linked to it.
  const links = sharedRead(uid, 'links', () => myLinks(uid));
  const got = await Promise.all(G.contests().map(async c => {
    const final = Object.keys(c.prizeFinal || {}).filter(k => c.prizeFinal[k]).sort();
    // Only a final class has saved results. Asked for alongside the entry, under the classes that are final now.
    const res = final.length ? read(`results ${c.id} ${final}`, () => G.db().list(`contests/${c.id}/results`)) : [];
    let e = await read('entry ' + c.id, () => G.db().get(`contests/${c.id}/entries/${uid}`));
    if (!e && (await links).some(l => l.status === 'linked' && l.cid === c.id)) e = {id: uid, uid, name: '', counts: {}, carsFor: {}, linked: true};
    if (!e && !(judged && final.length && (G.onTeam(c) || await read('judge ' + c.id, () => G.db().get(`contests/${c.id}/judges/${uid}`))))) return null;
    return {contest: c, date: String(eventStart(c) || ''), season: G.seasonKey(c) || '', entry: e, results: await res || []};
  }));
  if (C.uid === uid) C.loaded = true;
  return Object.assign(got.filter(Boolean).sort((a, b) => b.date.localeCompare(a.date)), {missed});
}

// Runs fn one at a time. Calls that come in meanwhile become one more run after it, so changes that keep coming never
// throw away a page that has nearly loaded.
export function oneAtATime(fn) {
  let going = null, again = false;
  return function run() {
    if (going) { again = true; return going; }
    going = fn().finally(() => { going = null; if (again) { again = false; run().catch(() => {}); } });
    return going;
  };
}

// Put a page on screen, unless it's already there: replacing it for nothing can swallow a tap that is under way.
let SHOWN = {html: '', el: null};
export function showHTML(app, html, force = false) {
  if (!force && html === SHOWN.html && SHOWN.el && SHOWN.el === app.firstElementChild) return;
  app.innerHTML = html; SHOWN = {html, el: app.firstElementChild};
}
