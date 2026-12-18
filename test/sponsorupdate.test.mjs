import assert from 'node:assert/strict';
import {alertText, digestEmail, trackUrl} from '../src/sponsorupdate.js';
import {prizeSort, typeOrder} from '../public/lib/prizes.js';
assert.equal(alertText('A', [{title: 'Pro 1st Trophy', status: 'delivered', how: 'shipped', courier: 'ups', tracking: '1Z9'}]), 'Pro 1st Trophy: Delivered (shipped, UPS 1Z9)');
assert.equal(alertText('A', [{status: 'progress'}, {status: 'progress'}]), '2 prizes: In progress');
assert.ok(trackUrl('usps', '94 00 1').endsWith('tLabels=94001'));
const html = digestEmail('MRR', [{cid: 'e', event: 'Jan', where: 'Pro 1st', title: 'T', status: 'progress'}, {cid: 'e', event: 'Jan', where: 'Pro 1st', title: 'T', status: 'delivered', how: 'shipped', courier: 'fedex', tracking: '77<1>', note: 'two boxes'}], 'https://s');
assert.ok(html.includes('77&lt;1&gt;') && html.includes('two boxes') && !html.includes('In progress'));   // latest status only, escaped
// display order: custom order, then type order, then value
const ps = [{id: 'a', kind: 'product', value: 50}, {id: 'b', kind: 'trophy', value: 10}, {id: 'c', kind: 'trophy', value: 30}];
assert.deepEqual(prizeSort(ps, typeOrder({}, null), null).map(p => p.id), ['c', 'b', 'a']);
assert.deepEqual(prizeSort(ps, typeOrder({prizeOrder: {types: ['product']}}, null), null).map(p => p.id), ['a', 'c', 'b']);
assert.deepEqual(prizeSort(ps, typeOrder({}, {prizeOrder: {types: ['product', 'trophy']}}), ['b']).map(p => p.id), ['b', 'a', 'c']);
console.log('sponsorupdate pure ok');
{ const {nudgeEmail} = await import('../src/sponsorupdate.js');
  const h = nudgeEmail('Acme', {name: 'Jan <Rumble>', classes: [{id: 'k', name: 'Pro'}]}, [{title: 'Trophy', award: {type: 'place', classId: 'k', place: 1}, make: {by: '2027-01-02', status: 'progress'}}], 'https://s');
  if (!h.includes('Jan &lt;Rumble&gt;') || !h.includes('Pro 1st') || !h.includes('In progress')) throw new Error('nudge email'); console.log('nudge ok'); }
