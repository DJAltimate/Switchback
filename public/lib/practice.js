// Practice events: a copy of an event to try everything on, with nothing counted. Pure logic, tested in Node and shared
// with the Worker.
//
// A practice event is an ordinary contests/{cid} record with a `practice` field, so judging, check-in and results run
// the very same code as a real contest. What keeps it apart:
//  - liveOnly() drops it from the one list of events the app works from (home.js) and from the server's jobs, so it is in
//    no standings, stats, badges, histories, reminders or announcements;
//  - the security rules only let someone register who opened its invite link (contests/{cid}/invited/{uid});
//  - it stops by itself before the real contest day (practice.end) and is deleted 30 days later (practice.del).
//
// practice = {of: the real event's id, ofName, end: ms, del: ms}
import {eventDays, localMs, nextDay, tzOf} from './regwindow.js';
import {addEntry} from './moveentry.js';

const DAY = 864e5, KEEP_DAYS = 30, SPARE_DAYS = 7;
export const isPractice = c => !!c?.practice;
export const liveOnly = cs => (cs || []).filter(c => !c.practice);
export const practiceOver = (c, now = Date.now()) => isPractice(c) && now >= Number(c.practice.end || 0);

// The word goes in the event's name, because the name is on every screen, email, alert, share link and calendar entry.
export const practiceName = name => (/^practice\b/i.test(String(name || '').trim()) ? String(name).trim() : `PRACTICE: ${String(name || '').trim()}`);
export const practiceTitle = (c, title) => (isPractice(c) && !/practice/i.test(title) ? `PRACTICE: ${title}` : title);
export const practiceNote = c => (isPractice(c) ? '<p style="background:#ffd84d;color:#1b1612;padding:8px 12px;border-radius:8px;font-weight:700">This is a PRACTICE event. Nothing in it counts, and no prizes are really given out.</p>' : '');

// When a practice stops: as the real contest day begins. Real event has no date, or is already here: a week after the practice day.
export function practiceEnd(real, day) {
  const start = eventDays(real).start;
  return start > day ? localMs(start, '00:00', tzOf(real)) : localMs(nextDay(day), '00:00', tzOf(real)) + SPARE_DAYS * DAY;
}
export const practiceDel = end => end + KEEP_DAYS * DAY;

// Left behind when copying: the real event's own history, dates and season, and everything that reaches outside it.
const SKIP = ['id', '_cid', '_pin', 'practice', 'createdBy', 'createdAt', 'published', 'regOpen', 'regMode', 'regFrom', 'regUntil', 'regAnnounced', 'emailsAt', 'tidyAt', 'regOpenAt', 'regCloseAt', 'regEarlyAt',
  'regEarlyFrom', 'returningAt', 'requestsDone', 'start', 'end', 'dates', 'name', 'prizeFinal', 'prizeSkip', 'prizeNotified', 'prizeNotifiedTo', 'resultsMail', 'vote', 'recap', 'calSeq', 'seasonId', 'season',
  'seriesId', 'liveWins', 'nudges', 'copiedFrom', 'courseOpenAt', 'formLinked'];
export function practiceDoc(real, {name, day, of, uid}) {
  const end = practiceEnd(real, day);
  return keepPractice({...Object.fromEntries(Object.entries(real).filter(([k]) => !SKIP.includes(k))), practice: {of, ofName: real.name || '', end, del: practiceDel(end)},
    name, start: day, end: day, dates: [], tz: tzOf(real), regMode: 'open', regOpenAt: {date: '', time: ''}, regCloseAt: {date: '', time: ''}, courseOpenAt: {date: '', time: ''}, regAnnounced: 0, createdBy: uid});
}
// Whatever is changed in Setup, a practice event stays one. Changes and returns c.
export function keepPractice(c) {
  if (!isPractice(c)) return c;
  Object.assign(c, {name: practiceName(c.name), published: false, countsSeason: false, regMode: c.regMode === 'closed' ? 'closed' : 'open'});
  ['seasonId', 'seriesId', 'season', 'liveWins', 'formLinked'].forEach(k => delete c[k]);
  return c;
}
// A prize to practice handing out: no winner, not tied to the stock list, a sponsor's work or a photo waiting for approval.
export function practicePrize(p) {
  const {id: _i, winner: _w, handoff: _h, handoffAt: _a, tracking: _t, stockTaken: _s, inventoryId: _n, sponsorId: _p, make: _m, ...rest} = p; return rest;
}

// ---------- start over ----------
// Kept: the setup, the judge PIN, the invite link, who joined, the judges and their phones, and the prizes (with no winners).
const KEEP = new Set(['invited', 'judges', 'judgeRivals', 'push', 'checks', 'perks', 'prizes', 'prizeCosts', 'commonPrizes', 'courseLinks', 'pinTries']), KEEP_PRIVATE = new Set(['judging', 'invite']);
export const PLAYED = ['prizeFinal', 'prizeSkip', 'prizeNotified', 'prizeNotifiedTo', 'resultsMail', 'recap', 'vote'];   // on the event itself
export const PLAYED_PRIZE = ['winner', 'handoff', 'handoffAt', 'tracking', 'stockTaken'];
// Paths under the event ("runs/abc") that starting over deletes.
export const clearedByReset = paths => paths.filter(p => { const [col, id] = p.split('/'); return col === 'private' ? !KEEP_PRIVATE.has(id) : !KEEP.has(col); });

// ---------- made-up drivers ----------
const FIRST = ['Rocky', 'Sandy', 'Cliff', 'Dusty', 'Ridge', 'Crystal', 'Boulder', 'Clay', 'Pebble', 'Flint', 'Mesa', 'Canyon', 'Slate', 'Gravel', 'Terra'], LAST = ['Testdriver', 'Samplesmith', 'Pretendo', 'Fakington', 'Mockworth', 'Demoski', 'Trialson'];
const KIDS = ['Zip', 'Turbo', 'Sprocket', 'Bolt', 'Gizmo'], TRUCKS = ['Red Test Rig', 'Blue Test Rig', 'Green Test Rig', 'Practice Crawler', 'Loaner'];
// n walk-ins (no accounts, no emails) spread over the classes: some in two classes, every fourth one bringing a youth driver.
// from = how many made-up drivers there are already, so names don't repeat.
export function madeUp(n, classes, {from = 0, id, now = Date.now()} = {}) {
  const ks = (classes || []).filter(k => k.id); if (!ks.length) return [];
  return Array.from({length: n}, (_, j) => {
    const i = from + j, kid = i % 4 === 3, uid = id(i), truck = TRUCKS[i % TRUCKS.length];
    let e = {uid, name: `${FIRST[i % FIRST.length]} ${LAST[(i + Math.floor(i / FIRST.length)) % LAST.length]}`, email: '', heard: 'Made up', madeUp: true, prev: false, setup: false, judge: 'no', adult: true, young: kid ? 1 : 0,
      self: {}, kidCounts: {}, kidConsent: kid, kidNames: kid ? [KIDS[i % KIDS.length]] : [], kidIds: kid ? [''] : [], counts: {}, carNumber: String(101 + i), carsFor: {}, ack: true, ts: now + j, present: false, free: 0};
    const add = (k, who) => { e = {...e, ...addEntry(e, k.id, who).entry}; };
    add(ks[i % ks.length], null);
    if (i % 3 === 2 && ks.length > 1) add(ks[(i + 1) % ks.length], null);
    if (kid) add(ks[(i + 2) % ks.length], 0);
    return {id: uid, entry: {...e, carsFor: Object.fromEntries(Object.entries(e.counts).map(([k]) => [k, {...(e.self?.[k] ? {s0: {id: '', name: truck, number: String(101 + i)}} : {}), ...(e.kidCounts?.[k]?.[0] ? {k0_0: {id: '', name: 'Kid ' + truck, number: String(301 + i)}} : {})}]))}};
  });
}
