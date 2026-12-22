import assert from 'node:assert/strict';
import {dropSponsorPhoto, groupPhotos, awarded, photoCutoff, photosClosed} from '../public/lib/prizephoto.js';
import {syncCommon, boxId} from '../public/commonprizes.js';
import {can} from '../public/lib/roles.js';
// an approved sponsor photo on one place stays when the common prize is edited, until the prize goes to another sponsor
const store = {}, db = {set: async (p, d, merge = true) => { store[p] = merge ? {...(store[p] || {}), ...d} : d; }, del: async p => { delete store[p]; }};
const prizes = () => Object.entries(store).filter(([k]) => k.includes('/prizes/')).map(([k, v]) => ({id: k.split('/').pop(), ...v}));
const cls = [{id: 'a', name: 'Pro'}], at = pl => 'contests/e/prizes/' + boxId('g', 'a', pl);
let g = {id: 'g', title: 'Winch', kind: 'product', sponsorId: 's1', photo: 'org', ticks: {a: [1, 2]}};
await syncCommon(db, 'e', g, cls, prizes(), {});
Object.assign(store[at(1)], {photo: 'theirs', photoBy: 'sponsor', photoVary: true});
g = {...g, value: 30, photo: 'org2'};
await syncCommon(db, 'e', g, cls, prizes(), {});
assert.deepEqual([store[at(1)].photo, store[at(1)].photoVary, store[at(1)].value, store[at(2)].photo], ['theirs', true, 30, 'org2']);
assert.equal(await syncCommon(db, 'e', g, cls, prizes(), {}), 0);   // nothing left to do
await syncCommon(db, 'e', {...g, sponsorId: 's2'}, cls, prizes(), {});
assert.deepEqual([store[at(1)].photo, store[at(1)].photoBy, store[at(1)].photoVary], ['org2', '', false]);
// templates and copied events leave it behind; an organizer's own photo travels
assert.deepEqual(dropSponsorPhoto({title: 'T', photo: 'x', photoBy: 'sponsor', photoVary: true}), {title: 'T', photo: ''});
assert.deepEqual(dropSponsorPhoto({title: 'T', photo: 'x'}), {title: 'T', photo: 'x'});
// review list: one row per picture; not declined ones, deleted prizes, or prizes now given by someone else
const ps = [{id: '1', sponsorId: 's'}, {id: '2', sponsorId: 's'}, {id: '3', sponsorId: 'other'}, {id: '4', sponsorId: 's'}];
const d = (id, o = {}) => ({id, sid: 's', state: 'waiting', photo: 'P', vary: false, at: 1, ...o});
const rows = groupPhotos([d('1'), d('2'), d('3'), d('4', {state: 'declined'}), d('gone')], ps);
assert.deepEqual(rows.map(r => r.items.map(x => x.p.id)), [['1', '2']]);
assert.equal(groupPhotos([d('1'), d('2', {vary: true})], ps).length, 2);
assert.ok(awarded({winner: {tie: []}}) && !awarded({winner: null}));
// approving is off unless an organizer switches it on
const mod = perms => can({email: 'm@x.com', verified: true}, [{email: 'm@x.com', compId: 'c', role: 'moderator', perms, events: [], until: 0}], {id: 'e', compId: 'c'}, 'prizephotos');
assert.equal(mod(['prizes']), false); assert.equal(mod(['prizephotos']), true);
// cutoff: 24 hours before the first day's start time, or before midnight that day when no daily times are set
const ev = {start: '2027-01-09', end: '2027-01-10', tz: 'America/Chicago'};
assert.equal(new Date(photoCutoff({...ev, dayStart: '09:00', dayEnd: '17:00'})).toISOString(), '2027-01-08T15:00:00.000Z');
assert.equal(new Date(photoCutoff(ev)).toISOString(), '2027-01-08T06:00:00.000Z');
assert.ok(!photosClosed(ev, photoCutoff(ev) - 1) && photosClosed(ev, photoCutoff(ev)) && !photosClosed({}, 9e15));
console.log('prizephoto ok');
