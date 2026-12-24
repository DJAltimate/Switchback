import {seasonOf, truckKey, priorEvents, pastWinners, needEntries, pastWinOf, winnerTruck, freshSince, photoProblem, shineScale, shineScaleName} from '../public/lib/shine.js';
import assert from 'node:assert/strict';

assert.equal(seasonOf({start: '2027-03-06'}), '2027', 'season defaults to the start year');
assert.equal(seasonOf({start: '2027-03-06', season: ' 2027 Spring '}), '2027 Spring');
assert.equal(seasonOf({}), '');
assert.equal(truckKey({carId: 'c1', carName: 'Red'}), 'car:c1');
assert.equal(truckKey({uid: 'u1', carName: '  Red   Bronco '}), 'name:u1:red bronco');
assert.equal(truckKey({id: 'u1', carName: 'red bronco'}), 'name:u1:red bronco', 'entries read from Firestore carry their uid as id');
assert.equal(truckKey({}), '');

const done = (winners, extra = {}) => ({state: 'done', winners, ...extra});
const contests = [
  {id: 'jan', compId: 'mrr', name: 'January', start: '2027-01-09', vote: done({'1/24': 'amy'}, {winnerTrucks: {'1/24': winnerTruck({uid: 'amy', carId: 'g1', carName: 'Goat', display: 'Amy', scale: '1/24'})}})},
  {id: 'feb', compId: 'mrr', name: 'February', start: '2027-02-06', vote: done({'1/18': 'bo', '1/24': 'cy'})},        // older event: no winnerTrucks
  {id: 'mar', compId: 'mrr', name: 'March', start: '2027-03-06', vote: {state: 'closed'}},
  {id: 'apr', compId: 'mrr', name: 'April', start: '2027-04-03', vote: done({'1/30': 'dee'}, {winnerTrucks: {'1/30': {uid: 'dee', carId: 'g9', carName: 'Later'}}})},
  {id: 'dec', compId: 'mrr', name: 'Last year', start: '2026-12-05', vote: done({'1/24': 'eve'}, {winnerTrucks: {'1/24': {uid: 'eve', carId: 'g5'}}})},
  {id: 'other', compId: 'xyz', name: 'Other series', start: '2027-01-02', vote: done({'1/24': 'fay'}, {winnerTrucks: {'1/24': {uid: 'fay', carId: 'g6'}}})},
  {id: 'open', compId: 'mrr', name: 'Not confirmed', start: '2027-01-20', vote: {state: 'closed', winners: null}},
];
const mar = contests.find(c => c.id === 'mar');
assert.deepEqual(priorEvents(contests, mar, 'mar').map(x => x.id), ['jan', 'feb'], 'same competition and season, confirmed, not later, not itself');
assert.deepEqual(needEntries(contests, mar, 'mar'), ['feb']);
const feb = {feb: [{id: 'bo', uid: 'bo', carId: '', carName: 'Blue Moon', display: 'Bo', scale: '1/18'}, {id: 'cy', uid: 'cy', carId: 'g3', carName: 'Rock Cat', display: 'Cy', scale: '1/24'}]};
const past = pastWinners(contests, mar, 'mar', id => feb[id]);
assert.deepEqual(past.map(p => [p.key, p.eventId, p.scale]), [['name:bo:blue moon', 'feb', '1/18'], ['car:g3', 'feb', '1/24'], ['car:g1', 'jan', '1/24']]);
assert.equal(pastWinners(contests, mar, 'mar').length, 1, 'without the older entries only saved winners count');

// The truck is out, not the driver, and in every scale.
assert.equal(pastWinOf({uid: 'amy', carId: 'g1', scale: '1/18'}, past)?.eventName, 'January');
assert.equal(pastWinOf({uid: 'amy', carId: 'g2', scale: '1/24'}, past), null, 'the same driver with another truck can win');
assert.equal(pastWinOf({uid: 'bo', carName: 'blue  moon'}, past)?.eventId, 'feb', 'typed trucks match by owner and name');
assert.equal(pastWinOf({uid: 'zed', carName: 'Blue Moon'}, past), null, 'another owner\'s truck with the same name is fine');

// A new season starts fresh; a season label can group events across years.
assert.equal(pastWinners(contests, {compId: 'mrr', start: '2028-01-08'}, 'n').length, 0);
const labeled = contests.map(c => ({...c, season: '2026-27'}));
assert.deepEqual(priorEvents(labeled, {compId: 'mrr', start: '2027-03-06', season: '2026-27'}, 'mar').map(x => x.id).sort(), ['dec', 'feb', 'jan']);
// No competition: no season.
assert.deepEqual(priorEvents(contests, {start: '2027-03-06'}, 'x'), []);
// Fresh photos: added no more than 90 days before the event, or before today while the event is still ahead.
const at = d => Date.parse(d + 'T00:00:00Z'), now = at('2026-12-24');
const ev = {start: '2027-01-09', regFrom: at('2026-12-23')};
assert.equal(freshSince(ev, now), at('2026-09-25'), '90 days before today');
assert.equal(freshSince(ev, at('2027-02-01')), at('2026-10-11'), '90 days before the event once it has started');
assert.equal(photoProblem({photo: 'x', photoAt: at('2026-12-01')}, ev, now), '', 'older than registration opening is fine');
assert.equal(photoProblem({photo: 'x', photoAt: now}, {start: '2027-06-01'}, now), '', 'a new photo passes for an event months away');
assert.match(photoProblem({photo: 'x', photoAt: at('2026-09-01')}, ev, now), /more than 90 days old/);
// Photos saved before the app dated them count from the day the truck was added, never later than when dating began.
assert.equal(photoProblem({photo: 'x', ts: at('2026-12-19')}, ev, now), '', 'no photo date, truck added lately');
assert.match(photoProblem({photo: 'x', ts: at('2027-06-01')}, {start: '2027-06-05'}, at('2027-06-02')), /more than 90 days old/, 'a truck given later doesn\u2019t make its old photo new');
assert.match(photoProblem({photo: 'x'}, ev, now), /more than 90 days old/, 'no dates at all: take a new one');
assert.match(photoProblem({name: 'T'}, ev), /no photo/);
// 1/32 trucks compete with 1/30 for Best in Show
const S3 = ['1/18', '1/24', '1/30'];
assert.deepEqual(['1/32', '1/30', '1/24', '1/10', ''].map(x => shineScale(x, S3)), ['1/30', '1/30', '1/24', '', '']);
assert.equal(shineScale('1/32', ['1/18']), ''); assert.equal(shineScale('1/32', ['1/30', '1/32']), '1/32');
assert.equal(shineScaleName('1/30', S3), '1/30 or 1/32'); assert.equal(shineScaleName('1/24', S3), '1/24');
console.log('shine ok');
