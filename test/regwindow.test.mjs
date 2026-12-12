import assert from 'node:assert/strict';
import {localMs, regWindow, regState, regFields, eventDays, fmtWhen, regLine, closeShown, fmtDays} from '../public/lib/regwindow.js';
let n = 0; const t = (name, f) => { f(); n++; };
const CH = 'America/Chicago';
t('local time to ms, standard and daylight time', () => {
  assert.equal(new Date(localMs('2026-12-05', '19:00', CH)).toISOString(), '2026-12-06T01:00:00.000Z');   // CST = UTC-6
  assert.equal(new Date(localMs('2026-07-04', '19:00', CH)).toISOString(), '2026-07-05T00:00:00.000Z');   // CDT = UTC-5
  assert.equal(new Date(localMs('2026-03-08', '03:30', CH)).toISOString(), '2026-03-08T08:30:00.000Z');   // just after spring forward
  assert.equal(new Date(localMs('2026-12-05', '', 'America/Los_Angeles')).toISOString(), '2026-12-05T08:00:00.000Z');
});
t('contest days: new fields, then older dates list', () => {
  assert.deepEqual(eventDays({start: '2026-12-05', end: '2026-12-06'}), {start: '2026-12-05', end: '2026-12-06'});
  assert.deepEqual(eventDays({start: '2026-12-05', end: ''}), {start: '2026-12-05', end: '2026-12-05'});
  assert.deepEqual(eventDays({dates: [{date: '2026-12-04', label: 'Setup day'}, {date: '2026-12-05', label: 'Contest day'}, {date: '2026-12-06', label: 'Contest day 2'}]}), {start: '2026-12-05', end: '2026-12-06'});
  assert.deepEqual(eventDays({dates: [{date: '2026-12-05', label: ''}]}), {start: '2026-12-05', end: '2026-12-05'});
  assert.deepEqual(eventDays({}), {start: '', end: ''});
});
t('always closes at midnight after the last contest day', () => {
  const w = regWindow({start: '2026-12-05', end: '2026-12-06', tz: CH});
  assert.equal(new Date(w.until).toISOString(), '2026-12-07T06:00:00.000Z'); assert.equal(w.from, 0);
});
t('early close and open time', () => {
  const c = {start: '2026-12-05', end: '2026-12-06', tz: CH, regOpenAt: {date: '2026-11-01', time: '19:00'}, regCloseAt: {date: '2026-12-03', time: '21:00'}};
  const w = regWindow(c); assert.equal(new Date(w.from).toISOString(), '2026-11-02T01:00:00.000Z'); assert.equal(new Date(w.until).toISOString(), '2026-12-04T03:00:00.000Z');
  // close date without a time: end of that day; a close after the event is capped by the event
  assert.equal(new Date(regWindow({...c, regCloseAt: {date: '2026-12-03'}}).until).toISOString(), '2026-12-04T06:00:00.000Z');
  assert.equal(new Date(regWindow({...c, regCloseAt: {date: '2027-01-01'}}).until).toISOString(), '2026-12-07T06:00:00.000Z');
});
t('states', () => {
  const base = {start: '2026-12-05', end: '2026-12-05', tz: CH, published: true, regMode: 'auto', regOpenAt: {date: '2026-11-01', time: '19:00'}};
  const c = {...base, ...regFields(base)}, at = s => new Date(s).getTime();
  assert.equal(regState(c, at('2026-11-01T12:00:00Z')).why, 'before');
  assert.equal(regState(c, at('2026-11-02T01:00:00Z')).why, 'open');
  assert.equal(regState(c, at('2026-12-06T05:59:00Z')).why, 'open');
  assert.equal(regState(c, at('2026-12-06T06:00:00Z')).why, 'ended');
  assert.equal(regState({...c, published: false}, at('2026-11-05T00:00:00Z')).why, 'draft');
  assert.equal(regState({...c, regMode: 'open'}, at('2026-10-01T00:00:00Z')).why, 'open', 'override opens early');
  assert.equal(regState({...c, regMode: 'open'}, at('2026-12-07T00:00:00Z')).why, 'ended', 'override still closes after the event');
  assert.equal(regState({...c, regMode: 'closed'}, at('2026-11-05T00:00:00Z')).why, 'closed');
  assert.equal(regState({...base, regMode: 'auto', regFrom: 0, regUntil: 0, start: ''}, at('2030-01-01T00:00:00Z')).why, 'open', 'no dates: stays open');
});
t('older events keep their switch but close after their contest day', () => {
  const old = {regOpen: true, dates: [{date: '2026-12-05', label: 'Contest day'}]};
  assert.equal(regState(old, new Date('2026-12-05T20:00:00Z').getTime()).open, true);
  assert.equal(regState(old, new Date('2026-12-06T07:00:00Z').getTime()).why, 'ended');
  assert.equal(regState({...old, regOpen: false}, 0).why, 'closed');
});
t('labels', () => {
  const s = regState({start: '2026-12-05', tz: CH, regMode: 'open'}, new Date('2026-12-01T00:00:00Z').getTime());
  assert.match(regLine(s), /until Sat, Dec 5, 11:59\s?PM CST/);
  assert.equal(closeShown(localMs('2026-12-03', '21:00', CH), CH), localMs('2026-12-03', '21:00', CH));
  assert.equal(fmtDays({start: '2026-12-05', end: '2026-12-06'}), 'Sat, Dec 5 – Sun, Dec 6, 2026');
  assert.equal(fmtDays({start: '2026-12-05'}), 'Sat, Dec 5, 2026');
  assert.match(fmtWhen(localMs('2026-11-01', '19:00', CH), CH), /Sun, Nov 1, 7:00\s?PM CST/);
});
console.log(`regwindow: ${n} passed`);
