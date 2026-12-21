import {seasonStatus, seasonsOn, seasonIdOf, bucketSeasons, suggestName, defaultRange, firstSeason, titleMinimum, seasonRecord, rangeText, findSeries, seriesIdOf, seriesMinimum, seriesRecord, bySeries, tieKey, tieDecision} from '../public/lib/seasons.js';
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
// Series live inside a season; an event in a series is in that series' season, whatever its date.
const W2 = {...W, series: [{id: 'cup', name: 'Crawler Cup'}]};
assert.equal(seasonIdOf({compId: 'k', seriesId: 'cup', seasonId: 'i'}, [W2, I], '2027-05-20'), 'w');
assert.equal(seasonIdOf({compId: 'k', seriesId: 'gone'}, [W2, I], '2027-02-14'), 'w', 'a deleted series falls back');
assert.equal(findSeries([I, W2], 'cup').season.id, 'w');
assert.equal(seriesIdOf({compId: 'k', seriesId: 'cup'}, [W2]), 'cup');
assert.equal(seriesIdOf({compId: 'x', seriesId: 'cup'}, [W2]), '', 'only its own competition');
assert.deepEqual([seriesMinimum(4, 'all'), seriesMinimum(4, 'allButOne'), seriesMinimum(6, 'allButOne'), seriesMinimum(6, 'none')], [4, 4, 5, 0]);
assert.deepEqual(seriesRecord({name: ' Cup ', points: '', bestN: '3', minRule: 'allButOne', awards: true}, 'cup'), {id: 'cup', name: 'Cup', points: [], bestN: 3, minRule: 'allButOne', awards: true, prizes: false, final: false});
assert.deepEqual(seriesRecord({name: 'Cup', points: '10, 8 6', minRule: 'bogus'}, 'c').points, [10, 8, 6]);
assert.equal(seriesRecord({name: ''}, 'c'), 'Give the series a name.');
const evs = [{id: 'a', s: 'cup', d: '2027-01-10'}, {id: 'b', s: '', d: '2026-12-05'}, {id: 'c', s: 'cup', d: '2026-12-20'}];
assert.deepEqual(bySeries(W2, evs, e => e.s, e => e.d).map(g => [g.series?.id || null, g.events.map(e => e.id)]), [['cup', ['a', 'c']], [null, ['b']]]);
// Tie decisions stand only while the same drivers are tied.
const key = tieKey('season', 'SCX24 Stock');
assert.equal(key, 'season~scx24_stock');
const ties = {[key]: {how: 'runoff', winner: 'p#self', drivers: ['q#self', 'p#self']}};
assert.equal(tieDecision(ties, key, ['p#self', 'q#self']).winner, 'p#self');
assert.equal(tieDecision(ties, key, ['p#self', 'r#self']), null, 'different drivers tied now: ask again');
console.log('seasons ok');
