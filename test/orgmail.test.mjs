import assert from 'node:assert/strict';
import {applicationEmail, decisionEmail} from '../src/orgmail.js';
const a = {compName: 'Rock <Rumble>', name: 'Ann Lee', email: 'a@x.com', where: 'Shop', rules: 'SORRCA', often: 'Monthly', about: 'Hi', status: 'approved', compId: 'rr-1'};
assert.ok(applicationEmail(a, 'https://s').includes('Rock &lt;Rumble&gt;'));
assert.ok(decisionEmail(a, 'https://s').includes('#/k/rr-1'));
assert.ok(decisionEmail({...a, status: 'declined', reason: 'Too far'}, 'https://s').includes('Too far'));
console.log('org email tests passed');
