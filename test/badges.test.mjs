import assert from 'node:assert/strict';
import {BADGES, badgeLines, driverBadges, badgeNews} from '../public/lib/badges.js';
const buttons = [{id: 'prog', label: 'Progress (gate cleared)', pts: -3}, {id: 'gate', label: 'Gate touch', pts: 10}, {id: 'roll', label: 'Rollover', pts: 5}, {id: 'hoj', label: 'Hand of Judge', pts: 10}, {id: 'lava', label: 'LAVA!!!', pts: 20}, {id: 'bonus', label: 'BONUS', pts: -5}];
let n = 0;
const L = (ev, o = {}) => ({runId: 'r' + ++n, cid: 'e' + ev, event: 'Event ' + ev, date: `2027-01-${String(ev).padStart(2, '0')}`, classId: 'k', cls: 'K', driver: 'a#self', carId: 'c1', place: 4, of: 8, others: 7, counts: {gate: 1}, buttons, total: 0, timeMs: 100000, limitMs: 480000, timedOut: false, pointOut: false, ...o});
const B = (lines, x = {}) => Object.fromEntries(driverBadges({lines, ...x}).map(b => [b.id, b]));
const times = (k, f) => Array.from({length: k}, (_, i) => f(i + 1));
assert.equal(BADGES.length, 27); assert.equal(new Set(BADGES.map(b => b.id)).size, 27);

let b = B([]); assert.ok(Object.values(b).every(x => !x.got), 'nothing without results'); assert.equal(Object.keys(b).length, 27);
assert.equal(driverBadges({lines: [], self: false}).length, 23, 'youth drivers don\'t see judging or Show & Shine badges');
b = B([L(1, {pointOut: true}), L(2)]); assert.equal(b.first.at.event, 'Event 1'); assert.equal(b.full.at.event, 'Event 2'); assert.equal(b.clean.got, false);
// clean runs in a row: a point-out or a penalty starts the count again
const clean = {counts: {prog: 5}};
assert.equal(B([L(1, clean), L(2, clean), L(3), L(4, clean)]).spotless.n, 1); assert.equal(B([L(1, clean), L(2, clean), L(3, {...clean, timedOut: true}), L(4, clean)]).spotless.got, false);
b = B(times(3, i => L(i, clean))); assert.equal(b.spotless.at.event, 'Event 3'); assert.ok(b.needle.got); assert.equal(b.rubber.n, 3); assert.equal(b.hands.of, 10);
assert.equal(B(times(5, i => L(i))).rubber.got, true); assert.equal(B(times(10, i => L(i))).hands.got, true);
assert.equal(B(times(5, i => L(i, {buttons: [buttons[1]]}))).rubber.got, false, 'rules without a rollover penalty don\'t count');
b = B(times(5, i => L(i, {counts: {bonus: 2, prog: 40}}))); assert.equal(b.bonus.at.event, 'Event 5'); assert.deepEqual([b.keeper.level, b.keeper.n, b.keeper.of, b.keeper.at.event], [1, 200, 500, 'Event 3']);
assert.equal(B([L(1, {timeMs: 471000})]).clock.got, true); assert.equal(B([L(1, {timeMs: 470000})]).clock.got, false); assert.equal(B([L(1, {timeMs: 480000, timedOut: true})]).clock.got, false);
// podiums and wins
b = B([L(1, {place: 3}), L(2, {place: 5}), L(3, {place: 1}), L(4, {place: 2}), L(5, {place: 3})]); assert.equal(b.box.at.event, 'Event 1'); assert.equal(b.top.at.event, 'Event 3'); assert.equal(b.hat.at.event, 'Event 5'); assert.equal(b.comeback.at.event, 'Event 3');
assert.equal(B([L(1, {place: 4}), L(2, {place: 1})]).comeback.got, false, '4th of 8 is the top half');
assert.equal(B([L(1, {place: 1}), L(1, {place: 2})]).double.got, false, 'two trucks in one class'); assert.equal(B([L(1, {place: 1}), L(1, {place: 2, classId: 'j'})]).double.got, true);
assert.equal(B([L(1, {place: 1}), L(2, {place: 1})]).stable.n, 1); assert.equal(B([L(1, {place: 1}), L(2, {place: 1, carId: 'c2'})]).stable.got, true);
// ties and events
const docs = [{contest: {id: 'e1'}, results: [{classId: 'k', rows: [{driver: 'a#self', total: 0, timeMs: 100000}, {driver: 'b#self', total: 0, timeMs: 120000}]}]}];
assert.deepEqual(badgeLines([L(1, {place: 1}), L(1, {place: 2, driver: 'b#self'})], docs).map(l => [l.of, l.tieWin]), [[2, true], [2, false]]);
b = B([...times(10, i => L(i)), L(10)]); assert.ok(b.regular.got && b.faithful.got); assert.deepEqual([b.trail.n, b.trail.of], [10, 25]);
// whole seasons
const four = ['e1', 'e2', 'e3', 'e4'], S = (over, held = four) => ({seasons: {s: {over, held}}});
b = B(times(4, i => L(i)), S(true)); assert.ok(b.iron.got && b.lava.got); assert.equal(b.iron.at.event, 'Event 4');
b = B(times(4, i => L(i)), S(false)); assert.ok(!b.iron.got && !b.lava.got, 'not before the season is over'); assert.equal(b.iron.note, 'This season: 4 of 4 events so far');
b = B(times(3, i => L(i)), S(true)); assert.ok(!b.iron.got && b.lava.got, '3 of 4 is at least 60%'); assert.equal(B(times(2, i => L(i)), S(true)).lava.got, false);
assert.equal(B([...times(3, i => L(i)), L(4, {counts: {lava: 1}})], S(true)).lava.got, false); assert.equal(B([L(1), L(2)], S(true, ['e1', 'e2'])).iron.got, false, 'two events is too short a season');
// everything that isn't a run
b = B([], {shine: [{event: 'X', date: '2027-01-01'}, {event: 'Y', date: '2027-02-01', win: true}], judged: [{event: 'X', date: '2027-01-01', n: 0}, {event: 'Y', date: '2027-02-01', n: 26}], titles: [{scope: 'Winter', date: '2027-03-01'}]});
assert.deepEqual([b.show.at.event, b.bis.at.event, b.seat.at.event, b.gavel.at.event, b.champ.at.event], ['X', 'Y', 'Y', 'Y', 'Winter']);
// news since last time
const now = driverBadges({lines: [L(1)]}); let w = badgeNews(now, undefined); assert.deepEqual(w.fresh, ['first', 'full']); assert.deepEqual(badgeNews(now, w.seen).fresh, []); assert.deepEqual(badgeNews(now, {...w.seen, top: 1}).lost, ['top']);
console.log('badges tests passed');
