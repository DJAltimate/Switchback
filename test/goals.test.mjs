import assert from 'node:assert/strict';
import {GOAL_TYPES, goalTitle, suggest, goalRecord, goalProgress, isOpen} from '../public/lib/goals.js';
import {setupRecord, saveSetup, setupRows} from '../public/lib/setups.js';
const buttons = [{id: 'g', label: 'Gate marker', pts: 10}, {id: 'r', label: 'Rollover', pts: 5}];
const L = (ev, g, o = {}) => ({cid: 'e' + ev, event: 'E' + ev, date: `2027-01-0${ev}`, season: 's', fun: false, place: 2, others: 4, beat: 3, counts: {g}, buttons, timedOut: false, pointOut: false, ...o});
const G = (type, target, o = {}) => ({id: 'x', driver: 'self', type, target, season: 's', from: '2027-01-02', ...o}), run = {over: false, held: ['e1', 'e2']}, end = {...run, over: true};
const lines = [L(1, 3), L(1, 1), L(2, 0), L(3, 9, {fun: true})];
let p = goalProgress(G('gate', 1), lines, run); assert.deepEqual([p.state, p.text, p.steps.map(s => s.v)], ['going', '1.3 so far', ['2', '0']], 'fun runs stay out of a season goal');
assert.equal(goalProgress(G('gate', 1.5), lines, run).state, 'on'); assert.equal(goalProgress(G('gate', 1.5), lines, end).state, 'reached'); assert.equal(goalProgress(G('gate', 1), lines, end).state, 'missed');
p = goalProgress(G('gate', 1, {season: ''}), lines, null); assert.equal(p.now, 4.5, 'no season: everything from the day it was set, fun runs too');
assert.equal(goalProgress(G('pen', 5), [], run).state, 'none'); assert.equal(goalProgress(G('pen', 5), [], end).state, 'missed'); assert.equal(goalProgress(G('field', 70), lines, run).state, 'on');
p = goalProgress(G('podium', 3), lines, run); assert.deepEqual([p.state, p.text], ['reached', '3 of 3']); assert.equal(goalProgress(G('clean', 2), lines, run).state, 'going'); assert.equal(goalProgress(G('win', 1), lines, end).state, 'missed'); assert.equal(goalProgress(G('events', 2), lines, run).now, 2);
assert.equal(goalProgress(G('every', 1), lines, run).state, 'on'); assert.equal(goalProgress(G('every', 1), lines, end).state, 'reached'); assert.equal(goalProgress(G('every', 1), lines, {over: false, held: ['e1', 'e2', 'e9']}).state, 'missed'); assert.equal(goalProgress(G('every', 1), [], {over: false, held: []}).state, 'none');
assert.ok(isOpen('on') && !isOpen('missed'));
assert.equal(suggest('gate', lines.slice(0, 2)), 1, 'too few runs: the usual start'); assert.equal(suggest('gate', [L(1, 4), L(1, 4), L(2, 4)]), 3); assert.equal(suggest('field', [L(1, 0), L(1, 0), L(2, 0)]), 85);
assert.equal(typeof goalRecord({type: 'win', target: '0'}), 'string'); assert.equal(typeof goalRecord({type: 'win', target: ''}), 'string'); assert.equal(typeof goalRecord({type: 'every'}), 'string'); assert.equal(typeof goalRecord({type: 'nope', target: 1}), 'string'); assert.equal(goalRecord({type: 'gate', target: '0.55'}).target, 0.6);
assert.equal(goalTitle(G('win', 1)), '1 win'); assert.equal(goalTitle(G('podium', 3)), '3 podiums'); assert.equal(goalTitle(G('field', 60)), 'Beat 60% of the field'); GOAL_TYPES.forEach(t => assert.ok(goalTitle(G(t.id, 1))));

// setups
assert.equal(typeof setupRecord({date: '', tires: 'x'}), 'string'); assert.equal(typeof setupRecord({date: '2027-01-01', tires: ' '}), 'string');
const a = setupRecord({date: '2027-01-01', tires: ' Stock '}), b = setupRecord({date: '2027-01-03', tires: 'stock', battery: '3S'}); assert.equal(a.tires, 'Stock');
let log = saveSetup(saveSetup([], b), a); assert.deepEqual(log.map(x => x.date), ['2027-01-01', '2027-01-03']); assert.equal(saveSetup(log, {...b, date: '2027-01-04'}, '2027-01-03').length, 2, 'moving a date replaces it');
const many = (ev, beat) => Array.from({length: 3}, () => L(ev, 0, {beat})), rows = setupRows(log, [...many(2, 1), ...many(3, 3), L(3, 0)]);
assert.deepEqual([rows[0].s.runs, rows[1].s.runs, rows[0].better, rows[1].better, rows[1].to], [4, 3, 'yes', '', '2027-01-03']); assert.deepEqual(rows[0].changed, [{k: 'battery', was: ''}], 'capitals alone are not a change');
assert.equal(setupRows(log, many(2, 1))[0].better, '', 'needs 3 runs on both sides');
console.log('goals and setups tests passed');
