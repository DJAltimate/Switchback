// Worker jobs with Google, Resend and Crawlagon faked: shapes of requests and results.
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import {toFS, gToken} from '../src/gfs.js';
import {fromFirestore} from '../src/confirm.js';
import {syncContest} from '../src/jobs.js';
import {decodeShare, summarize, onCrawlagon} from '../src/crawlagon.js';

// toFS <-> fromFirestore round trip
const v = {a: 1, b: 1.5, c: 'x', d: true, e: null, f: [1, 'y'], g: {h: {i: 2}}};
assert.deepEqual(fromFirestore({fields: toFS(v).mapValue.fields}), v);

// Service-account token: signs an RS256 JWT and trades it for an access token
const kp = await crypto.subtle.generateKey({name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, true, ['sign', 'verify']);
const pkcs8 = Buffer.from(await crypto.subtle.exportKey('pkcs8', kp.privateKey)).toString('base64');
const env = {GOOGLE_SA_KEY: JSON.stringify({client_email: 'sb@p.iam.gserviceaccount.com', private_key: `-----BEGIN PRIVATE KEY-----\n${pkcs8.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`}), FIREBASE_PROJECT_ID: 'p', RESEND_API_KEY: 'k', MAIL_FROM: 'a@b.c', ADMIN_EMAIL: 'admin@b.c'};
const calls = [], db = {};
const put = (path, obj, ut = '2026-01-01T00:00:00Z') => { db[path] = {name: `projects/p/databases/(default)/documents/${path}`, fields: toFS(obj).mapValue.fields, updateTime: ut}; };
put('contests/c1', {name: 'Rumble', classes: [{id: 'k1', name: 'SCX24', limit: 2}]});
put('contests/c1/entries/a', {name: 'Amy Smith', email: 'amy@x', counts: {}, wait: {}});
put('contests/c1/entries/w1', {name: 'Wes Ortiz', email: 'wes@x', counts: {}, wait: {k1: {n: 1, ts: 1}}});
put('contests/c1/entries/w2', {name: 'Zoe Kim', email: 'zoe@x', counts: {}, wait: {k1: {n: 2, ts: 2}}});
globalThis.fetch = async (url, o = {}) => {
  url = String(url); calls.push({url, o});
  if (url.includes('oauth2.googleapis.com')) {
    const jwt = new URLSearchParams(o.body).get('assertion'), [h, p, s] = jwt.split('.');
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', kp.publicKey, Buffer.from(s, 'base64url'), new TextEncoder().encode(h + '.' + p));
    return new Response(JSON.stringify(ok ? {access_token: 'AT', expires_in: 3600} : {error: 'bad sig'}), {status: ok ? 200 : 400});
  }
  if (url.includes('api.resend.com')) return new Response('{}', {status: 200});
  const m = /documents\/(.+?)(\?|$)/.exec(url), path = m && decodeURIComponent(m[1]);
  assert.equal(o.headers.authorization, 'Bearer AT');
  if (o.method === 'PATCH') { const cur = db[path]; if (url.includes('currentDocument.updateTime') && cur && !url.includes(encodeURIComponent(cur.updateTime))) return new Response('{}', {status: 412});
    const mask = [...url.matchAll(/updateMask.fieldPaths=([^&]+)/g)].map(x => decodeURIComponent(x[1]));
    const fields = {...(cur?.fields || {})}; mask.forEach(f => { const b = JSON.parse(o.body).fields; if (b[f]) fields[f] = b[f]; else delete fields[f]; });
    db[path] = {name: 'x/' + path, fields, updateTime: '2026-01-02T00:00:00Z'}; return new Response(JSON.stringify(db[path]), {status: 200}); }
  if (db[path]) return new Response(JSON.stringify(db[path]), {status: 200});
  const kids = Object.entries(db).filter(([k]) => k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/')).map(([, d]) => d);
  return new Response(JSON.stringify(kids.length ? {documents: kids} : {}), {status: kids.length ? 200 : 404});
};
assert.equal(await gToken(env), 'AT');
// Waitlist: limit 2, nobody entered, Wes (1) then Zoe (2) waiting -> Wes moves in; Zoe (2) doesn't fit in the 1 left.
let r = await syncContest(env, 'c1', 'https://site');
assert.equal(r.moved, 1);
assert.deepEqual(fromFirestore(db['contests/c1/entries/w1']), {name: 'Wes Ortiz', email: 'wes@x', counts: {k1: 1}, wait: {}});
assert.equal(fromFirestore(db['contests/c1/live/classes']).use.k1.used, 1);
assert.ok(calls.some(c => c.url.includes('resend') && JSON.parse(c.o.body).to[0] === 'wes@x'), 'Wes emailed');
assert.ok(calls.some(c => c.url.includes('resend') && JSON.parse(c.o.body).to[0] === 'admin@b.c'), 'admin told');
r = await syncContest(env, 'c1', 'https://site'); assert.equal(r.moved, 0, 'running again moves nobody');

// Crawlagon: a share is z1.<base64url deflate-raw JSON>
const course = {format: 'crawlagon-course', v: 1, brand: 'mrr', dline: [[0, 0, 5], [10, 20, 5], [30, 40, 5]],
  pieces: [{id: 't-crawlagon-gate-crawlagon-gate-start-stl', pos: [0, 0]}, {id: 't-crawlagon-gate-crawlagon-gate-number-3-stl', pos: [12, 22]}, {id: 't-crawlagon-gate-crawlagon-gate-bonus-stl', pos: [30, 40]}, {id: 'f-standard-tile-terrain-1', cell: [1, 2]}]};
const z = 'z1.' + Buffer.from(await new Response(new Blob([JSON.stringify(course)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()).toString('base64url');
const s = summarize(await decodeShare(z));
assert.deepEqual(s.counts, {start: 1, 3: 1, bonus: 1}); assert.equal(s.pieces, 4); assert.deepEqual(s.bounds, [0, 0, 30, 40]);
globalThis.fetch = async u => String(u).includes('crawlagon-sync') ? new Response(JSON.stringify({code: z}), {status: 200}) : new Response('', {status: 404});
const cr = await (await onCrawlagon({request: new Request('https://x/api/crawlagon?link=' + encodeURIComponent('https://builder.crawlagon3d.com/c/6KFk08yT?sca_ref=1'))})).json();
assert.equal(cr.code, '6KFk08yT'); assert.equal(cr.gates.length, 3);
// The numbered markers added 2026-12-22 (two to a gate), in a link that holds the whole course, sent as a body.
const mk = (t, x, y) => ({id: `t-gate-markers-by-altimate-rc-gate-${t}-stl`, pos: [x, y], comp: 1});
const deflate = async o => 'z1.' + Buffer.from(await new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()).toString('base64url');
const whole = 'https://builder.crawlagon3d.com/#course=' + await deflate({...course, pieces: ['s', '01', '02', '09', '10', 'f'].flatMap((t, i) => [mk(t, i * 10, 0), mk(t, i * 10, 8)]).concat({id: 't-easter-2026-xl-2-easter-2026-stl', pos: [5, 5]})});
// A fork is a second path. Firestore refuses a list directly inside a list, so nothing in the map may be one, or Setup can't be saved.
const fk = summarize({...course, dforks: [[[10, 20, 5], [15, 60, 5], [30, 40, 5]]], pieces: [mk('b', 1, 1), mk('b', 2, 2)]});
assert.deepEqual(fk.line, [0, 0, 10, 20, 30, 40]); assert.deepEqual(fk.forks, [{pts: [10, 20, 15, 60, 30, 40]}]); assert.deepEqual(fk.counts, {bonus: 2}); assert.equal(fk.bounds[3], 60);
// Bonus gates read from the driving line. The course goes right along y = 0 through gates 1 and 2, with a fork between them: 1 bonus
// gate on the line, 2 on the other way round. Also a bonus gate past the finish, a lone marker, and a gate right under the line, a level down.
{ const pair = (t, x, y, dz = 0) => [{...mk(t, x, y - 80), dz}, {...mk(t, x, y + 80), dz}], pt = (x, y, z = 0) => [x, y, z];
  const forked = {...course, dline: [0, 300, 500, 700, 900, 1100, 1300, 1500, 1800].map(x => pt(x, 0)), dforks: [[pt(500, 0), pt(500, 400), pt(900, 400), pt(900, 0)]],
    pieces: [...pair('01', 400, 0), ...pair('02', 1000, 0), ...pair('f', 1400, 0), ...pair('b', 700, 0), ...pair('b', 600, 400), ...pair('b', 800, 400), ...pair('b', 1700, 0), ...pair('b', 1200, 0, 400), mk('b', 3000, 0)]};
  assert.deepEqual(summarize(forked).bonus, {steps: [{after: 1, a: 1, b: 2}], end: 1, loose: 3});
  // The builder's own list (gateInfo, 2026-12-22) names the ways, and what it says about a gate's side wins over the line.
  const tie = (ps, gid) => ps.map(x => ({...x, gid})), gi = (id, side) => ({id, kind: 'bonus', fork: 1, side}), named = {...forked, pieces: [...forked.pieces.slice(0, 6), ...tie(pair('b', 700, 0), 'x'), ...tie(pair('b', 600, 400), 'y'), ...tie(pair('b', 3000, 0), 'z')],
    gateInfo: {v: 1, gates: [gi('x', 'A'), gi('y', 'B'), gi('z', 'B')], forks: [{fork: 1, A: {name: 'Easier'}, B: {name: 'Hard:er'}}]}};
  assert.deepEqual(summarize(named).bonus, {steps: [{after: 1, a: 1, b: 2, an: 'Easier', bn: 'Hard er'}], end: 0, loose: 0});
  assert.deepEqual(summarize({...named, gateInfo: {...named.gateInfo, forks: [{fork: 1, A: {name: 'Side A'}, B: {name: 'Side B'}}]}}).bonus.steps, [{after: 1, a: 1, b: 2}], 'ways nobody named');
  assert.deepEqual(summarize({...forked, dforks: [], pieces: forked.pieces.slice(0, 8)}).bonus, {steps: [{after: 1, a: 1, b: null}], end: 0, loose: 0}, 'no fork'); }
const nested = v => Array.isArray(v) ? v.some(x => Array.isArray(x) || nested(x)) : !!v && typeof v === 'object' && Object.values(v).some(nested);
assert.ok(!nested(fk) && !nested(s), 'no list directly inside a list');
const send = async body => { const r = await onCrawlagon({request: new Request('https://x/api/crawlagon', {method: 'POST', body})}); return {status: r.status, ...await r.json()}; };
const wr = await send(whole + '\n');
assert.deepEqual(wr.counts, {start: 2, 1: 2, 2: 2, 9: 2, 10: 2, finish: 2}); assert.equal(wr.link, whole); assert.equal(wr.gates.find(g => g.kind === 'number').label, '1');
assert.match((await send(whole.slice(0, 90))).error, /cut short/); assert.match((await send('https://builder.crawlagon3d.com/')).error, /share link/); assert.match((await send('#course=z1.' + 'a'.repeat(70000))).error, /too long/);

assert.equal(typeof worker.scheduled, 'function');
// Backups: the whole database in pages of 500, whatever the collections are called, gzipped JSON into R2, older than 30 days removed
import('../src/jobs.js').then(async ({backupNow}) => {
  const store = {'switchback-2020-01-01.json.gz': {uploaded: new Date('2020-01-01')}}, queries = []; let endless = false;
  globalThis.fetch = async (url, o = {}) => { url = String(url);
    if (url.includes('oauth2')) return new Response(JSON.stringify({access_token: 'AT', expires_in: 3600}));
    if (url.endsWith(':runQuery')) { const q = JSON.parse(o.body).structuredQuery; queries.push(q);
      const doc = p => ({document: {name: 'projects/p/databases/(default)/documents/' + p, fields: {state: {stringValue: 'done'}}, updateTime: 't'}});
      return new Response(JSON.stringify(endless || !q.startAt ? Array.from({length: 500}, (_, i) => doc('contests/c1/runs/r' + (i + 1))) : ['contests/c1/results/k1', 'contests/c1/pinTries/u1', 'driverCards/d1', 'truckCards/t1', 'members/a', 'seasons/s1', 'brandNew/x'].map(doc))); }
    return new Response('', {status: 404}); };
  const BACKUPS = {put: async (k, v, m) => { store[k] = {uploaded: new Date(), v, m}; }, list: async () => ({objects: Object.entries(store).map(([key, x]) => ({key, uploaded: x.uploaded}))}), delete: async k => { delete store[k]; }};
  const r = await backupNow({...env, BACKUPS});
  assert.equal(r.count, 503); assert.equal(r.partial, false); assert.deepEqual(queries.map(q => q.from), [[{allDescendants: true}], [{allDescendants: true}]]);
  assert.equal(queries[1].startAt.values[0].referenceValue.split('/').pop(), 'r500');
  assert.ok(!store['switchback-2020-01-01.json.gz'], 'old backup removed');
  const saved = JSON.parse(await new Response(new Blob([store[r.name].v]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  assert.equal(saved.docs[0].path, 'contests/c1/runs/r1'); assert.deepEqual(saved.docs.slice(500).map(d => d.path), ['members/a', 'seasons/s1', 'brandNew/x'], 'results and PIN tries left out'); assert.deepEqual(saved.docs[0].fields, {state: {stringValue: 'done'}});
  // Too big for one run: saved as partial, and the nightly job says so by email.
  endless = true; assert.equal((await backupNow({...env, BACKUPS})).partial, true); const f = globalThis.fetch, mails = [];
  globalThis.fetch = async (u, o) => (String(u).includes('resend') ? (mails.push(JSON.parse(o.body).subject), new Response('{}')) : f(u, o));
  let job; worker.scheduled({cron: '0 8 * * *'}, {...env, BACKUPS, RESEND_API_KEY: 'k', MAIL_FROM: 'a@b', BUG_EMAIL: 'c@d'}, {waitUntil: p => { job = p; }}); await job;
  assert.deepEqual(mails, ['Switchback backup is incomplete']);
  console.log('worker ok');
});
