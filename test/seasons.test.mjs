import {seasonStatus, seasonsOn, seasonIdOf, bucketSeasons, suggestName, defaultRange, firstSeason, titleMinimum, seasonRecord, rangeText} from '../public/lib/seasons.js';
import assert from 'node:assert/strict';
const W = {id: 'w', compId: 'k', name: 'Winter 2026–27', start: '2026-12-01', end: '2027-03-31', published: true};
const I = {id: 'i', compId: 'k', name: 'Indoor League 2027', start: '2027-01-10', end: '2027-04-30', published: true};
const S = {id: 's', compId: 'k', name: 'Summer 2027', start: '2027-06-01', end: '2027-08-31', published: false};
const F = {id: 'f', compId: 'k', name: 'Fall 2026', start: '2026-09-01', end: '2026-11-30', published: true};
assert.equal(seasonStatus(W, '2026-12-19'), 'current');
assert.equal(seasonStatus(W, '2026-11-30'), 'future');
assert.equal(seasonStatus(W, '2027-04-01'), 'past');
assert.equal(seasonStatus(W, '2027-03-31'), 'current', 'the last day still counts');
// Overlap: earliest start first.
assert.deepEqual(seasonsOn([I, W], '2027-02-14').map(s => s.id), ['w', 'i']);
// An event's season: its own pick, else by its date, else none.
assert.equal(seasonIdOf({compId: 'k', seasonId: 'i'}, [W, I], '2027-02-14'), 'i');
assert.equal(seasonIdOf({compId: 'k'}, [W, I], '2027-02-14'), 'w');
assert.equal(seasonIdOf({compId: 'k', seasonId: 'gone'}, [W, I], '2027-05-01'), '', 'a deleted season falls back to the date');
assert.equal(seasonIdOf({compId: 'other'}, [W], '2026-12-19'), '', 'only its own competition\'s seasons');
// Dropdown buckets.
let b = bucketSeasons([W, I, S, F], '2027-02-01');
assert.deepEqual([b.current.map(s => s.id), b.future.map(s => s.id), b.past.map(s => s.id)], [['w', 'i'], [], ['f']], 'unpublished hidden from the public');
b = bucketSeasons([W, I, S, F], '2027-02-01', {staff: true});
assert.deepEqual(b.future.map(s => s.id), ['s']);
b = bucketSeasons([W, I, S, F], '2027-05-15', {staff: true});
assert.deepEqual([b.current.map(s => s.id), b.future.map(s => s.id), b.past.map(s => s.id)], [['s'], [], ['i', 'w', 'f']], 'off-season: the next season moves up to Current');
// Names and ranges.
assert.equal(suggestName('2026-12-01', '2027-03-31'), 'Winter 2026\u201327');
assert.equal(suggestName('2027-06-01', '2027-08-31'), 'Summer 2027');
assert.deepEqual(defaultRange('2026-12-05'), {start: '2026-12-01', end: '2027-03-31'});
assert.deepEqual(defaultRange('2027-01-20'), {start: '2027-01-01', end: '2027-04-30'});
assert.deepEqual(firstSeason(['2026-12-19', '2026-12-05', '']), {start: '2026-12-01', end: '2027-03-31', name: 'Winter 2026\u201327'});
assert.deepEqual(firstSeason(['2026-12-05', '2027-06-12']).end, '2027-06-30', 'stretches to cover every event');
assert.equal(firstSeason([]), null);
// 60% rounded up.
assert.equal(titleMinimum(8, 60), 5);
assert.equal(titleMinimum(4, 60), 3);
assert.equal(titleMinimum(1, 60), 1);
assert.equal(titleMinimum(5, 0), 0);
// Form checks.
assert.equal(seasonRecord({start: '2027-01-01', end: '2026-12-01'}), 'The season has to end after it starts.');
assert.equal(seasonRecord({start: '', end: ''}), 'Pick a start and an end date.');
const r = seasonRecord({name: ' ', start: '2026-12-01', end: '2027-03-31', points: '25, 20,x 16', minPct: '60'});
assert.deepEqual([r.name, r.points, r.minPct], ['Winter 2026\u201327', [25, 20, 16], 60]);
assert.equal(rangeText(W), 'Dec 1, 2026 \u2013 Mar 31, 2027');
console.log('seasons ok');
