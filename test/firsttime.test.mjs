import {firstTimeOf, racers, unasked, firstTimers} from '../public/lib/firsttime.js';
import {recapOf} from '../public/lib/recap.js';
import assert from 'node:assert/strict';

// answers: the form's own, an older entry's, what the desk said; prev:false alone means nobody asked
assert.equal(firstTimeOf({answers: {prev: 'No'}}, null), true); assert.equal(firstTimeOf({answers: {prev: 'Yes'}}, null), false);
assert.equal(firstTimeOf({form: {prev: 'No'}}, null), true);
assert.equal(firstTimeOf({prev: false}, null), null, 'an old walk-in was never asked');
assert.equal(firstTimeOf({answers: {prev: 'No'}, firstTime: false}, null), false, 'the desk wins');
assert.equal(firstTimeOf({kidFirst: [true, null]}, 0), true); assert.equal(firstTimeOf({kidFirst: [true, null]}, 1), null); assert.equal(firstTimeOf({answers: {prev: 'No'}}, 0), null, 'a parent\'s answer isn\'t the child\'s');

const pat = {id: 'pat', adult: true, young: 2, counts: {a: 2}, self: {}, kidCounts: {a: [1, 1]}, answers: {}, kidFirst: [true, null]};
assert.deepEqual(racers(pat), [0, 1], 'a parent who isn\'t racing isn\'t asked'); assert.deepEqual(unasked(pat), [1]); assert.deepEqual(unasked({...pat, withdrawn: true}), []);

const run = (id, uid, kid = null, x = {}) => ({id, uid, kid, classId: 'a', display: uid, ...x});
const E = [{id: 'amy', answers: {prev: 'No'}, kidFirst: [true]}, {id: 'bo', answers: {prev: 'Yes'}}, {id: 'walk-x1', firstTime: true, prev: false}, {id: 'old', prev: false}];
const R = [run('amy_a_0', 'amy'), run('amy_b_0', 'amy'), run('amy_a_1', 'amy', 0, {kidId: 'k1'}), run('bo_a_0', 'bo'), run('walk-x1_a_0', 'walk-x1')];
assert.equal(firstTimers(R, E), 3, 'each person once, youth drivers on their own');
assert.equal(firstTimers(R.map(r => (r.uid === 'walk-x1' ? {...r, uid: 'cy', kidId: ''} : r)), E), 3, 'still right after a walk-in is linked to an account');
assert.equal(firstTimers(R, E, new Set(['amy#self'])), 2, 'someone in earlier results isn\'t new, even if their form says so');
assert.equal(firstTimers([...R, run('old_a_0', 'old')], E), null, 'no count while somebody wasn\'t asked');
assert.equal(firstTimers([...R, run('old_a_0', 'old')], E, new Set(['old#self'])), 3, 'unless earlier results answer it');
assert.equal(firstTimers([...R, run('gone_a_0', 'gone')], E), null, 'nor when a registration was deleted');
assert.equal(firstTimers([run('bo_a_0', 'bo')], E), 0);

// in the recap: only a number, only people with a final score
const c = {prizeFinal: {a: 1}, classes: [{id: 'a', name: 'Stock'}]}, sc = id => ({id, runId: id, classId: 'a', status: 'final', total: 1, timeMs: 1});
const rec = x => recapOf({contest: c, runs: [...R, run('old_a_0', 'old')], scores: ['amy_a_0', 'amy_a_1', 'bo_a_0'].map(sc), ...x});
assert.equal(rec({entries: E}).first, 2); assert.equal(rec({}).first, null, 'an event that doesn\'t ask has no count');
console.log('firsttime ok');
