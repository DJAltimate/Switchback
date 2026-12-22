import assert from 'node:assert/strict';
import {bonusAfter, bonusButton, fitAfter, setAfter, madeAfter, nudgeAfter, finishLabel} from '../public/lib/finish.js';
import {RULESETS} from '../public/lib/rulesets.js';
const mrr = RULESETS.find(r => r.id === 'mrr').scoreButtons;
assert.equal(bonusButton(mrr).id, 'bonus'); assert.equal(bonusButton([{id: 'x', label: 'Bonus lost', pts: 5}]), null);
// off unless the organizer sets a number, and only with a bonus button to count them on
assert.equal(bonusAfter({scoreButtons: mrr}), 0); assert.equal(bonusAfter({scoreButtons: mrr, bonusAfter: 2}), 2); assert.equal(bonusAfter({scoreButtons: mrr, bonusAfter: 99}), 10);
assert.equal(bonusAfter({scoreButtons: mrr, bonusAfter: -1}), 0); assert.equal(bonusAfter({scoreButtons: [], bonusAfter: 2}), 0); assert.equal(bonusAfter(null), 0);
let s = fitAfter('', 3); assert.equal(s, '...'); s = setAfter(s, 1, 'm'); assert.equal(s, '.m.'); assert.equal(madeAfter(s), 1); assert.equal(madeAfter(null), 0); assert.equal(fitAfter('mx', 1), 'm');
assert.equal(nudgeAfter('xm.', 1), 'mm.'); assert.equal(nudgeAfter('xm.', -1), 'xx.'); assert.equal(nudgeAfter('mm', 1), 'mm'); assert.equal(nudgeAfter('x.', -1), 'x.');
assert.equal(finishLabel({two: true, lead: true, n: 0}), 'Finish: stop timer & compare'); assert.equal(finishLabel({two: false, lead: true, n: 1}), 'Finish line: stop timer'); assert.match(finishLabel({two: true, lead: true, n: 1, timedOut: true}), /Time.s up/); assert.equal(finishLabel({two: true, lead: false, n: 1}), 'Course run is over');
console.log('finish tests passed');
