// The version number sets itself on deploy (scripts/stamp-build.mjs). Run: node test/build.test.mjs
import assert from 'assert/strict';
import {execFileSync} from 'child_process';
import {readFileSync, mkdtempSync, rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {buildId} from '../scripts/stamp-build.mjs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

assert.equal(buildId(new Date('2026-12-22T12:33:00Z'), 'c07d95c1234567'), '2026-12-22.0633-c07d95c');
assert.equal(buildId(new Date('2027-01-01T05:59:00Z')), '2026-12-31.2359', 'Central time, and no commit is fine');
assert.equal(buildId(new Date('2026-12-22T06:05:00Z'), "x'; bad"), '2026-12-22.0005', 'midnight is 00, and only a commit id is added');

// The stamped file reads back the way the update banner and the device check read it
const RE = /BUILD = '([^']+)'/, dir = mkdtempSync(join(tmpdir(), 'build-')), out = join(dir, 'build.mjs');
const stamp = env => execFileSync(process.execPath, ['scripts/stamp-build.mjs', out], {cwd: new URL('..', import.meta.url), env: {...process.env, WRANGLER_COMMAND: 'deploy', ...env}});
try {
  stamp({WORKERS_CI_COMMIT_SHA: 'abcdef0123456789'});
  const id = RE.exec(readFileSync(out, 'utf8'))[1];
  assert.match(id, /^\d{4}-\d\d-\d\d\.\d{4}-abcdef0$/);
  assert.equal((await import('file://' + out)).BUILD, id);
  rmSync(out); stamp({WRANGLER_COMMAND: 'dev'});
  assert.throws(() => readFileSync(out), 'wrangler dev leaves the file alone');
} finally { rmSync(dir, {recursive: true, force: true}); }
for (const f of ['public/app.js', 'public/devcheck.js']) assert.ok(read(f).includes(RE.source), f + ' still reads the version this way');

// Editing the version by hand is what made pull requests conflict
assert.equal(RE.exec(read('public/build.js'))[1], 'dev', 'Leave public/build.js alone: the version sets itself on deploy. Take the copy from main.');
assert.ok(/"build":\s*\{\s*"command":\s*"[^"]*node scripts\/stamp-build\.mjs"/.test(read('wrangler.jsonc')), 'wrangler.jsonc runs the stamp on deploy');
console.log('build: all tests passed');
