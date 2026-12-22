import {findWalkins, linkOps, isWalk} from '../public/lib/walklink.js';
import {classResults, myLines} from '../public/lib/driverstats.js';
import assert from 'node:assert/strict';
const contest = {id: 'e1', compId: 'p', name: 'Rumble', classes: [{id: 's', name: 'Stock'}, {id: 'm', name: 'Modified'}], prizeFinal: {s: 5}};
const runs = [{id: 'walk-a_s_0', uid: 'walk-a', kid: null, kidId: '', display: 'Pat L.', classId: 's'}, {id: 'walk-a_s_1', uid: 'walk-a', kid: 0, kidId: '', display: 'Mia (Pat L.)', classId: 's'},
  {id: 'x_s_0', uid: 'x', kid: null, display: 'Ann B.', classId: 's'}, {id: 'walk-b_s_0', uid: 'walk-b', kid: null, display: 'Pat Q.', classId: 's'}];
const scores = runs.map((r, i) => ({id: r.id, runId: r.id, classId: 's', status: 'final', total: i, timeMs: 1000, counts: {}}));
const saved = [{id: 's', ...classResults({contest, classId: 's', runs, scores})}], ev = [{contest, date: '2026-12-01', results: saved}];
assert.ok(isWalk('walk-a') && !isWalk('x') && !isWalk(''));
// Finding: full name, a youth driver's line comes with the parent's, a first name alone finds everyone called that.
let f = findWalkins(ev, ' pat  LEE '); assert.deepEqual(f.map(x => x.walkId), ['walk-a']); assert.deepEqual(f[0].rows.map(r => r.name), ['Pat L.', 'Mia (Pat L.)']);
assert.deepEqual(findWalkins(ev, 'Pat').map(x => x.walkId), ['walk-a', 'walk-b']); assert.deepEqual(findWalkins(ev, 'Ann Bell'), []); assert.deepEqual(findWalkins(ev, ''), []);
// Linking, then undoing.
const link = {cid: 'e1', compId: 'p', walkId: 'walk-a', uid: 'u1', kids: [{id: 'k9', nick: 'mia'}]};
const prizes = [{id: 'p1', winner: {uid: 'walk-a', display: 'Pat L.'}}, {id: 'p2', winner: {uid: 'x'}}, {id: 'p3'}], numbers = [{id: 'n1', uid: 'walk-a', holder: 'walk-a#nick:mia'}, {id: 'n2', uid: 'x', holder: 'x#self'}, {id: 'n3', uid: 'walk-a', holder: 'walk-a#self'}];
const all = {runs, prizes, numbers, saved}, apply = ops => { const s = {runs: [...all.runs], prizes: [...all.prizes], numbers: [...all.numbers], saved: [...all.saved]};
  ops.forEach(o => { const id = o.path.split('/').pop(), k = o.path.startsWith('numbers') ? 'numbers' : o.path.split('/')[2] === 'results' ? 'saved' : o.path.split('/')[2]; s[k] = s[k].map(x => (x.id !== id ? x : o.set ? {id, ...o.set} : {...x, ...o.update})); }); return s; };
let r = linkOps({link, contest, scores, ...all}); let now = apply(r.ops);
assert.deepEqual(now.runs.map(x => [x.uid, x.kidId || '']), [['u1', ''], ['u1', 'k9'], ['x', ''], ['walk-b', '']]);
assert.deepEqual(now.prizes.map(p => p.winner?.uid), ['u1', 'x', undefined]); assert.equal(now.prizes[0].winner.display, 'Pat L.');
assert.deepEqual(now.numbers.map(n => [n.uid, n.holder]), [['u1', 'u1#kid:k9'], ['x', 'x#self'], ['u1', 'u1#self']]);
assert.deepEqual(myLines([{contest, results: now.saved}], 'u1').map(l => [l.driver, l.place]), [['u1#self', 1], ['u1#kid:k9', 2]]);
assert.equal(linkOps({link, contest, scores, ...now}).ops.length, 0, 'nothing left the second time');
const before = JSON.stringify([runs.map(x => x.uid), prizes, numbers, saved]);
r = linkOps({link: {...link, moved: r.moved}, contest, scores, ...now, undo: true}); Object.assign(all, now); now = apply(r.ops);
assert.equal(JSON.stringify([now.runs.map(x => x.uid), now.prizes, now.numbers, now.saved]), before); assert.equal(now.runs[1].kidId, '');
console.log('walklink ok');
