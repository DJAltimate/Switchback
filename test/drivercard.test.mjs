import assert from 'node:assert/strict';
import {cardDoc, cardName, saidMinor, trophies, newId, okId, fieldText, PARTS} from '../public/lib/drivercard.js';
const L = (o = {}) => ({driver: 'u#self', cid: 'e1', event: 'Rumble', cls: 'Mod', date: '2026-11-01', place: 1, others: 4, beat: 4, counts: {}, buttons: [], ...o});
const all = Object.fromEntries(PARTS.map(([k]) => [k, true])), truck = {id: 'g1', name: 'Bronco', number: '27', model: 'SCX24', scale: '1/24', photo: 'data:image/jpeg;base64,AA', notes: 'secret motor', pedigree: [1]};
const src = {uid: 'u', name: 'Al B.', lines: [L(), L({cid: 'e2', place: 4, beat: 1, event: 'Two'}), L({driver: 'u#kid:k1', event: 'Kid event', name: 'Mia'})], badges: [{name: 'First Crawl', got: true}, {name: 'Gavel', got: false}],
  titles: [{scope: 'Fall', cls: 'Mod', driver: 'u#self'}, {scope: 'Kid title', cls: 'Mod', driver: 'u#kid:k1'}], awards: [{name: 'Most Improved', season: 'Fall'}], shine: [{event: 'Rumble', win: true}, {event: 'Two'}], truck};
let d = cardDoc({...src, show: all});
assert.deepEqual(d.stats, {events: 2, runs: 2, wins: 1, podiums: 1, beat: 5, others: 8});
assert.deepEqual(d.badges, ['First Crawl']); assert.deepEqual(d.trophies, ['Champion, Mod, Fall', 'Most Improved, Fall', 'Best in Show, Rumble', '1st, Mod, Rumble']);
assert.deepEqual(Object.keys(d.truck), ['name', 'number', 'model', 'scale', 'photo'], 'no build notes');
assert.ok(!/Mia|Kid|secret|k1/.test(JSON.stringify(d)), 'nothing about a youth driver, no notes');
assert.deepEqual(cardDoc({...src, show: {}}), {uid: 'u', name: 'Al B.'}, 'nothing that is switched off');
assert.equal(cardDoc({...src, show: all, truck: {name: 'x', photo: 'https://tracker.example/a.png'}}).truck.photo, '', 'only a photo saved in the garage');
assert.equal(trophies({lines: Array.from({length: 20}, () => L())}).length, 8); assert.equal(trophies({lines: [L({others: 0})]}).length, 0, 'alone in the class is no trophy');
assert.equal(cardName(' Alton ', 'brown'), 'Alton B.'); assert.equal(cardName('Al', ''), 'Al'); assert.equal(cardName('', ''), 'Driver');
assert.ok(saidMinor([{form: {}}, {form: {adult: 'No, 17 or younger'}}, {form: {adult: 'Yes, 18 or older'}}])); assert.ok(!saidMinor([{form: {adult: 'Yes, 18 or older'}}, {form: {adult: 'No, 17 or younger'}}])); assert.ok(!saidMinor([]));
const ids = new Set(Array.from({length: 200}, () => newId())); assert.equal(ids.size, 200); ids.forEach(i => assert.ok(okId(i))); assert.ok(!okId('../admins')); assert.ok(!okId(''));
assert.equal(fieldText({runs: 2, beat: 5, others: 8}), '5 of 8'); assert.equal(fieldText({runs: 5, beat: 5, others: 8}), '63%'); assert.equal(fieldText({runs: 1, beat: 0, others: 0}), '\u2014');
console.log('driver card tests passed');
