// Run alerts: who hears what, over a whole contest, and the Worker route that sends them.
import assert from 'node:assert/strict';
import {planAlerts, alertText, contestStarted, startWindow, timesLine, swapRuns, missRun, isLeft, isMissing, answerOf, missedAlert} from '../public/lib/runalerts.js';
import {planSchedule} from '../public/lib/schedule.js';
import {onRunAlerts, runAlerts, alertsTick, watchTick} from '../src/runalerts.js';
import {localMs} from '../public/lib/regwindow.js';

// ---- a contest on one course, seven drivers ----
let now = Date.parse('2027-01-09T18:00Z'), runs = [], state = {};
const add = n => runs.push({id: 'r' + n, uid: 'D' + n, display: 'D' + n, classId: 'k', courseId: 'c1', kid: null, state: 'waiting', seq: n});
const heard = () => { const p = planAlerts({rows: planSchedule({now, courses: [{id: 'c1'}], runs: runs.filter(r => !isLeft(r)), cycle: {c1: 360e3}}).rows, runs, state, now}); state = p.state; return p.msgs.map(m => `${m.run.uid} ${m.kind}`).sort().join(', '); };
const run = n => runs.find(r => r.uid === 'D' + n), set = (n, d) => { Object.assign(run(n), d); return heard(); };
const call = n => { now += 1e3; return set(n, {state: 'called', calledAt: now}); }, start = n => set(n, {state: 'running'}), done = n => { now += 300e3; return set(n, {state: 'done', finishedAt: now}); };
const waiting = () => runs.filter(r => r.state === 'waiting' && !isLeft(r)).sort((a, b) => a.seq - b.seq).map(r => r.uid).join(' ');
const swap = (n, m) => { now += 60e3; const p = swapRuns(run(n), run(m), runs, now); Object.assign(run(n), p.run); Object.assign(run(m), p.next); return heard(); };
const miss = (n, m) => { now += 60e3; Object.assign(run(n), missRun(run(n), now)); if (m) Object.assign(run(m), {state: 'called', calledAt: now}); return heard(); };
for (let i = 1; i <= 7; i++) add(i);
assert.equal(heard(), 'D1 next, D2 soon, D3 soon', 'starting the contest alerts the first three');
assert.equal(heard(), '', 'nothing twice');
assert.equal(call(1), 'D1 up, D2 next'); assert.equal(start(1), ''); assert.equal(done(1), 'D4 soon');
assert.equal(call(2), 'D2 up, D3 next');
// The swap: only the two drivers hear about it.
assert.equal(swap(2, 3), 'D2 swapped, D3 up'); assert.equal(waiting(), 'D2 D4 D5 D6 D7');
assert.equal(start(3), ''); assert.equal(done(3), 'D5 soon'); assert.equal(call(2), 'D2 up, D4 next');
assert.equal(swap(2, 4), 'D2 swapped, D4 up', 'a second swap works the same'); assert.equal(run(2).swaps, 2); assert.equal(waiting(), 'D2 D5 D6 D7');
assert.equal(done(4), 'D6 soon'); assert.equal(call(2), 'D2 up, D5 next');
// Can't find them: to the end, and their alerts start over.
assert.equal(miss(2, 5), 'D2 missed, D5 up, D6 next, D7 soon'); assert.equal(waiting(), 'D6 D7 D2'); assert.ok(isMissing(run(2)));
assert.equal(done(5), 'D2 soon'); assert.equal(call(6), 'D6 up, D7 next'); assert.equal(done(6), ''); assert.equal(call(7), 'D2 next, D7 up'); assert.equal(done(7), ''); assert.equal(call(2), 'D2 up');
assert.equal(miss(2, null), 'D2 missed', 'nobody left to call'); assert.equal(run(2).missed, 2);
assert.equal(set(2, {left: true, missOpen: false}), ''); assert.equal(waiting(), '', 'a driver who left is off the line');
now += 60e3; assert.equal(set(2, {left: false, seq: now}), 'D2 next', 'back on the schedule: alerts start over');

// Order changes: only people who need to know.
runs = []; state = {}; for (let i = 1; i <= 7; i++) add(i); heard();
assert.equal(set(6, {seq: 4.5, movedAt: ++now}), 'D6 order', 'the driver an organizer moved'); // D5 went one place later: not told
assert.equal(set(7, {seq: 4.2, movedAt: ++now}), 'D5 order, D7 order', 'two places later in all: told');
assert.equal(set(7, {seq: 1.5, movedAt: ++now}), 'D3 order, D7 soon', 'D3 was told 2 runs ahead, which is no longer true');
assert.equal(set(3, {seq: 0.5, movedAt: ++now}), 'D1 order, D2 order, D3 next');
// Undoing a call: the driver told "you're up" hears that they aren't.
assert.equal(call(3), 'D1 next, D3 up'); assert.equal(set(3, {state: 'waiting'}), 'D3 order'); assert.equal(set(3, {state: 'called'}), '', 'the same call put back is not sent again');
// The plan trades two drivers by a spot and back each minute (rest times): each level is told once, and no "order changed".
{ const rs = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({id, uid: id, display: id, courseId: 'c1', state: 'waiting', seq: i})), rows = s => [...s].map(id => rs.find(r => r.id === id)), all = []; let st = {}, t = 1e9;
  for (let i = 0; i < 12; i++) { const p = planAlerts({rows: rows(i % 2 ? 'bacde'.replace('cd', 'dc') : 'abcde'), runs: rs, state: st, now: t += 6e4}); st = p.state; all.push(...p.msgs.map(m => m.run.id + ' ' + m.kind)); }
  assert.deepEqual(all.sort(), ['a next', 'b next', 'b soon', 'c soon', 'd soon']); }
// Two courses are separate lines.
{ const rs = ['a', 'b', 'c', 'd'].map((id, i) => ({id, uid: id, display: id, courseId: i % 2 ? 'c2' : 'c1', state: 'waiting', seq: i})), p = planAlerts({rows: rs, runs: rs, now});
  assert.deepEqual(p.msgs.map(m => m.run.id + m.kind), ['anext', 'csoon', 'bnext', 'dsoon']); }

// ---- the words ----
const T = {display: 'Taylor M.', kid: null}, Z = {display: 'Zed (Taylor M.)', kid: 0};
assert.equal(alertText('up', T, {course: 'Course 1'}).title, 'You\u2019re up!'); assert.match(alertText('up', T, {course: 'Course 1'}).body, /go to Course 1 now/);
assert.equal(alertText('up', Z).title, 'Zed is up!'); assert.equal(alertText('next', Z).title, 'Zed is next'); assert.equal(alertText('next', T).title, 'You\u2019re next');
assert.equal(alertText('soon', Z, {ahead: 2}).title, 'Zed: 2 runs ahead'); assert.equal(alertText('soon', T, {ahead: 1}).title, '1 run ahead of you');
assert.match(alertText('swapped', {...T, swapWith: 'Sam O.'}).body, /swapped with Sam O\./); assert.match(alertText('order', T, {ahead: 0}).body, /next in line/);
assert.match(missedAlert({...T, missed: 2}, 'Course 1').body, /Missed 2 calls/);
assert.equal(answerOf({a: 'way', calledAt: 5}, {state: 'called', calledAt: 5}), 'way'); assert.equal(answerOf({a: 'way', calledAt: 4}, {state: 'called', calledAt: 5}), '', 'an answer to an earlier call doesn\u2019t count');

// ---- when the contest may start ----
const tz = 'America/Chicago', ev = {start: '2027-01-09', end: '2027-01-10', tz, dayStart: '10:00', contestStart: '12:00', dayEnd: '18:00'}, at = (d, t) => localMs(d, t, tz);
assert.equal(startWindow(ev, at('2027-01-09', '11:49')), null); assert.equal(startWindow(ev, at('2027-01-09', '11:50')).at, at('2027-01-09', '12:00'));
assert.ok(startWindow(ev, at('2027-01-09', '13:30')), 'running late'); assert.equal(startWindow(ev, at('2027-01-09', '18:00')), null); assert.equal(startWindow(ev, at('2027-01-10', '12:05')).at, at('2027-01-10', '12:00'));
assert.equal(startWindow({...ev, contestStart: ''}, at('2027-01-09', '12:00')), null);
assert.equal(timesLine(ev), 'Doors open 10:00 AM, contest starts 12:00 PM'); assert.equal(timesLine({contestStart: '09:30'}), 'Contest starts 9:30 AM'); assert.equal(timesLine({}), '');
const s0 = {at: at('2027-01-09', '12:00')};
assert.equal(contestStarted(null, [{calledAt: 1}]), false); assert.equal(contestStarted(s0, [], at('2027-01-09', '20:00')), true); assert.equal(contestStarted(s0, [], at('2027-01-10', '09:00')), false, 'day two is started again');
assert.equal(contestStarted(s0, [{calledAt: at('2027-01-10', '01:30')}], at('2027-01-10', '02:30')), true, 'past midnight');

// ---- the Worker ----
const S = crypto.subtle, b64 = b => Buffer.from(b).toString('base64url'), vk = await S.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
const env = {VAPID_PUBLIC_KEY: b64(await S.exportKey('raw', vk.publicKey)), VAPID_PRIVATE_KEY: (await S.exportKey('jwk', vk.privateKey)).d, FIREBASE_PROJECT_ID: 'p', GOOGLE_SA_KEY: '{}'};
const ua = await S.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']), keys = {p256dh: b64(await S.exportKey('raw', ua.publicKey)), auth: b64(crypto.getRandomValues(new Uint8Array(16)))};
const phone = n => ({subs: {a: {endpoint: 'https://push.example/' + n, keys}}}), tok = uid => 'x.' + b64(JSON.stringify({user_id: uid})) + '.y';
let db, tick, pushed, race, reads;
const fs = {hasSA: () => true,
  getDoc: async (e, p) => { reads.push(p); return db[p] ? {id: p.split('/').pop(), ...structuredClone(db[p])} : null; },
  listDocs: async (e, p) => { reads.push(p); return Object.keys(db).filter(k => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(k => ({id: k.split('/').pop(), ...structuredClone(db[k])})); },
  queryIn: async (e, at, col, f, vs) => (await fs.listDocs(e, `${at}/${col}`)).filter(d => vs.includes(d[f])),
  teamMembers: async () => [{email: 'org@x', role: 'organizer'}, {email: 'mod@x', role: 'moderator', perms: ['tech']}],
  commitDocs: async (e, ops) => { if (race) { const f = race; race = null; await f(); } for (const o of ops) if ((db[o.path]?._updateTime || '') !== o.updateTime) return false; for (const o of ops) db[o.path] = {...db[o.path], ...structuredClone(o.set), _updateTime: 't' + ++tick}; return true; }};
globalThis.fetch = async (u, o = {}) => { u = String(u);
  if (u.startsWith('https://push.example/')) { pushed.push(u.split('/').pop()); return new Response('', {status: 201}); }
  const who = JSON.parse(Buffer.from(o.headers.authorization.split('.')[1], 'base64url')).user_id;
  if (u.includes('/judges/')) return new Response('{}', {status: who.startsWith('judge') ? 200 : 404});
  return new Response('{}', {status: who === 'org' ? 404 : 403}); };
const wrun = (uid, seq, o = {}) => ({uid, classId: 'k', display: uid, kid: null, state: 'waiting', present: true, tech: true, paid: true, seq, ...o});
const fresh = () => { const t = Date.now(); tick = 0; pushed = []; reads = []; race = null; db = {'contests/c': {name: 'Rumble', compId: 'm', courses: [{id: 'c1', name: 'Course 1'}], classes: [{id: 'k', courseId: 'c1', feeAdult: 10}], minGap: 0}, 'contests/c/live/start': {at: t - 6e4},
  ...Object.fromEntries(['d1', 'd2', 'd3', 'd4'].map((u, i) => ['contests/c/runs/' + u, wrun(u, i + 1)])), ...Object.fromEntries(['d1', 'd2', 'd3', 'd4'].map(u => ['contests/c/push/' + u, phone(u)])),
  'contests/c/push/boss': {...phone('boss'), email: 'org@x'}, 'contests/c/push/tech': {...phone('tech'), email: 'mod@x'}, 'admins/none': {}}; };
const ask = async body => { const r = await onRunAlerts({request: new Request('https://s.test/api/run-alerts', {method: 'POST', body: JSON.stringify({cid: 'c', idToken: tok('judge1'), ...body})}), env}, fs); return {status: r.status, ...await r.json()}; };
const got = () => { const p = pushed.sort().join(' '); pushed = []; return p; };
fresh(); delete db['contests/c/live/start']; assert.equal((await ask()).started, false); assert.equal(got(), '', 'nothing before the contest is started');
fresh(); assert.equal((await ask({idToken: tok('org'), start: true})).sent, 3); assert.equal(got(), 'd1 d2 d3'); assert.ok(db['config/liveAlerts'].events.c > Date.now(), 'the every-minute check watches it');
await ask(); assert.equal(got(), '');
Object.assign(db['contests/c/runs/d1'], {state: 'called', calledAt: 5}); assert.deepEqual((await ask()).alerts.sort(), ['next', 'up']); assert.equal(got(), 'd1 d2');
// Send again: at most every 15 seconds.
assert.equal((await ask({again: 'd1'})).soon, true); db['contests/c/private/alerts'].runs.d1.upAt = Date.now() - 2e4; await ask({again: 'd1'}); assert.equal(got(), 'd1'); assert.equal((await ask({again: 'd2'})).sent, 0);
// A missed call reaches the organizer, not a moderator with other jobs.
Object.assign(db['contests/c/runs/d1'], missRun({state: 'called'}, Date.now())); Object.assign(db['contests/c/runs/d2'], {state: 'called', calledAt: 9});
{ const r = await ask(); assert.equal(r.staff, 1); assert.equal(got(), 'boss d1 d2 d3 d4'); }
// Two phones asking at the same moment: each alert once.
fresh(); race = async () => { await runAlerts(env, fs, 'c', 'https://s.test'); }; await ask(); assert.equal(got(), 'd1 d2 d3');
// Not checked in, not teched, unpaid or gone: not in line. An unpaid free entry is.
fresh(); Object.assign(db['contests/c/runs/d1'], {tech: false}); Object.assign(db['contests/c/runs/d2'], {left: true}); Object.assign(db['contests/c/runs/d3'], {paid: false}); await ask(); assert.equal(got(), 'd4');
fresh(); db = Object.fromEntries(Object.entries(db).map(([k, v]) => [k.replace('runs/d1', 'runs/d1_k_0'), v])); Object.assign(db['contests/c/runs/d1_k_0'], {k: 0, paid: false}); db['contests/c/entries/d1'] = {name: 'D', adult: true, counts: {k: 1}, free: 1}; await ask(); assert.equal(got(), 'd1 d2 d3');
// Who may ask.
fresh(); assert.equal((await ask({idToken: tok('driver')})).status, 403); assert.equal((await ask({idToken: 'junk'})).status, 403); assert.equal((await ask({cid: '../x'})).status, 400); assert.equal(got(), '');
// Every minute: a call whose phone lost its signal is caught, and an ordinary minute doesn't read every run.
fresh(); await ask({start: true}); got(); Object.assign(db['contests/c/runs/d1'], {state: 'called', calledAt: 7}); await alertsTick(env, fs); assert.equal(got(), 'd1 d2'); await alertsTick(env, fs); assert.equal(got(), '');
// Ten minutes before the planned start, organizers hear once that it's time.
fresh(); delete db['contests/c/live/start']; { const n = at('2027-01-09', '11:35'); Object.assign(db['contests/c'], ev); const b = {left: 9}; await watchTick(env, fs, n, b, [{id: 'c', ...ev}, {id: 'z'}]); assert.deepEqual(Object.keys(db['config/liveAlerts'].events), ['c']); assert.equal(b.left, 7);
  await alertsTick(env, fs, n); assert.equal(got(), ''); await alertsTick(env, fs, n + 15 * 60e3); assert.equal(got(), 'boss'); await alertsTick(env, fs, n + 16 * 60e3); assert.equal(got(), ''); }
fresh(); await alertsTick(env, fs); assert.deepEqual(reads, ['config/liveAlerts'], 'a quiet minute reads one record');
console.log('runalerts: all passed');
