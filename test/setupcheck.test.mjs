// Setup refuses nonsense, says what's wrong, and numbers in an event stay numbers.
import assert from 'node:assert/strict';
import {setupProblem, fixCourses, plainNumbers, plainScore} from '../public/lib/setupcheck.js';
const ok = {name: 'Rumble', start: '2027-01-09', end: '2027-01-09', dates: [{date: '', label: ''}], courses: [{id: 'c1'}, {id: 'c2'}], classes: [{id: 's', name: 'Stock', courseId: 'c1', feeAdult: 10, feeYoung: 5, limit: null}],
  scoreButtons: [{id: 'g', label: 'Gate', pts: -3}], timeLimitSec: 480, pointOut: 0};
const cls = x => ({...ok, classes: [{...ok.classes[0], ...x}]});
assert.equal(setupProblem(ok), ''); assert.equal(setupProblem({name: 'New event'}), '', 'a new, half-filled event can be saved');
assert.equal(setupProblem(cls({feeAdult: 0, feeYoung: '', limit: 0})), '', 'free classes and no limit are fine');
assert.equal(setupProblem({...ok, timeLimitSec: 0}), '', 'no time limit typed means the usual one');
for (const [bad, says] of [[{...ok, name: '  '}, /needs a name/], [{...ok, start: '0001-01-01'}, /year/], [{...ok, dates: [{date: '0202-01-01'}]}, /year/], [cls({name: ''}), /no name/], [cls({feeAdult: -10}), /Stock.*below zero/], [cls({feeYoung: 'abc'}), /below zero/], [cls({limit: -3}), /limit for Stock/],
  [{...ok, timeLimitSec: -5}, /at least 10/], [{...ok, timeLimitSec: 3}, /at least 10/], [{...ok, pointOut: -1}, /point out/], [{...ok, scoreButtons: [{label: '', pts: 1}]}, /scoring buttons/], [{...ok, scoreButtons: [{label: 'Gate', pts: null}]}, /points for Gate/]]) assert.match(setupProblem(bad), says);

assert.deepEqual(fixCourses({courses: [{id: 'c2'}], classes: [{id: 'a', courseId: 'c1'}, {id: 'b', courseId: 'c2'}]}).map(k => k.courseId), ['c2', 'c2'], 'a class never points at a course that is gone');
assert.deepEqual(fixCourses({courses: [], classes: [{id: 'a', courseId: 'c1'}]}), [{id: 'a', courseId: 'c1'}]);

const code = '<img src=x onerror=alert(1)>', p = plainNumbers({name: code, classes: [{id: 's', feeAdult: code, feeYoung: 5, limit: ''}], scoreButtons: [{id: 'g', pts: code}], courses: [{id: 'c1', map: {bounds: [0, 0, 1, code], line: [1, code], forks: [{pts: [code, 2]}], gates: [{kind: 'start', x: code, y: 2.5}]}}, {id: 'c2'}]});
assert.ok(!JSON.stringify([p.classes, p.scoreButtons, p.courses]).includes('<'), 'only numbers where the screens expect numbers');
assert.deepEqual(p.classes[0], {id: 's', feeAdult: 0, feeYoung: 5, limit: ''}); assert.equal(p.courses[0].map.gates[0].y, 2.5);
assert.equal(plainNumbers(null), null); assert.deepEqual(plainNumbers(ok), ok, 'a normal event is left as it is');
assert.deepEqual(plainScore({id: 'x', total: code, timeMs: null, base: -3, display: 'Pat'}), {id: 'x', total: 0, timeMs: null, base: -3, display: 'Pat'});
console.log('setupcheck ok');
