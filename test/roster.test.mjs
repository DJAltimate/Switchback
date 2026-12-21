import assert from 'node:assert/strict';
import {judgeStatus, nextRun, sortRoster} from '../public/lib/roster.js';
import {deriveQueue} from '../public/lib/queue.js';

const key = o => judgeStatus(o).key, deck = {when: 'deck', youth: false};
assert.deepEqual(judgeStatus({seat: 'Lead, A'}), {key: 'seat', note: 'Lead, A'});
assert.deepEqual(judgeStatus({}), {key: 'standby', note: 'standby'});
assert.equal(judgeStatus({assigned: 'A'}).note, 'standby, A');
assert.equal(key({off: true}), 'off');
// About to compete beats the seat (they need relieving), and the note still says where they sit.
assert.deepEqual(judgeStatus({seat: 'Lead, A', run: deck}), {key: 'soon', note: 'on deck · Lead, A'});
// Off duty beats everything, and a seat they still hold is called out.
assert.deepEqual(judgeStatus({off: true, seat: 'Lead, A', run: deck}), {key: 'off', note: 'off duty · still in seat: Lead, A · on deck'});
// A break request only takes someone off once they are out of the seat.
assert.equal(judgeStatus({seat: 'Lead, A', onBreak: true}).key, 'seat');
assert.equal(key({onBreak: true}), 'off');

// Against the real queue: running, at the line and on deck count; further back in the line doesn't.
const R = (id, uid, seq, x = {}) => ({id, uid, courseId: 'c1', state: 'waiting', present: true, tech: true, seq, display: id, ...x});
const {courses} = deriveQueue({courses: [{id: 'c1'}], deckSize: 2, runs: [R('a', 'A', 1, {state: 'running'}), R('b', 'B', 2, {state: 'called'}), R('c', 'C', 3), R('d', 'D', 4, {kid: 0}), R('e', 'E', 5)]});
const at = u => nextRun(courses, x => x === u);
assert.deepEqual(['A', 'B', 'C', 'D', 'E'].map(u => at(u)?.when), ['running', 'called', 'deck', 'deck', undefined]);
assert.equal(judgeStatus({run: at('D')}).note, 'youth driver on deck');
assert.deepEqual(sortRoster([{key: 'off', name: 'A'}, {key: 'standby', name: 'Z'}, {key: 'standby', name: 'B'}, {key: 'seat', name: 'Y'}, {key: 'soon', name: 'C'}]).map(x => x.name), ['Y', 'C', 'B', 'Z', 'A']);
console.log('roster ok');
