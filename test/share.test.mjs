import assert from 'node:assert/strict';
import {onShare} from '../src/share.js';
const S = s => ({stringValue: s});
const docs = {
  'contests/dec': {name: S('Mini Rock Rumble <December>'), published: {booleanValue: true}, start: S('2026-12-19'), end: S('2026-12-20'), location: S('Hobby shop'), about: S('Fast & fun tabletop crawling.'), bannerUrl: S('https://img.example/b.jpg')},
  'contests/draft': {name: S('Secret plan'), published: {booleanValue: false}},
  'competitions/mrr': {name: S('Mini Rock Rumble'), where: S('Texas'), status: S('active')},
};
globalThis.fetch = async u => { const m = /documents\/(.+?)(\?|$)/.exec(String(u)); const d = m && docs[m[1]]; return d ? new Response(JSON.stringify({fields: d})) : new Response('{}', {status: 404}); };
const env = {FIREBASE_PROJECT_ID: 'p', FIREBASE_API_KEY: 'k'};
const get = async p => { const r = await onShare({request: new Request('https://events.example' + p), env}); return {r, t: r.status === 200 ? await r.text() : ''}; };
let {r, t} = await get('/s/c/dec');
assert.ok(t.includes('og:title" content="Mini Rock Rumble &lt;December&gt;"'), 'escaped title');
assert.ok(t.includes('Sat, Dec 19 – Sun, Dec 20, 2026 · Hobby shop'), 'dates and place');
assert.ok(t.includes('og:image" content="https://img.example/b.jpg"') && t.includes('summary_large_image'));
assert.ok(t.includes('location.replace("/#/c/dec")'));
({t} = await get('/s/c/draft')); assert.ok(!t.includes('Secret') && t.includes('/#/c/draft'), 'unpublished events stay private');
({t} = await get('/s/k/mrr')); assert.ok(t.includes('og:title" content="Mini Rock Rumble"') && t.includes('/#/k/mrr'));
({t} = await get('/s/c/missing')); assert.ok(t.includes('og:title" content="Switchback"'));
({r} = await get('/s/x/../../etc')); assert.equal(r.status, 302);
console.log('share ok');
