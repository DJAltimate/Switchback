// Writes this deploy's version into public/build.js. Wrangler runs it by itself before every deploy and pull-request
// preview ("build" in wrangler.jsonc), so nobody edits the version by hand and pull requests don't clash over it.
// The stamped file only exists on the machine doing the deploy: the copy in git always says 'dev'.
// Run by hand: node scripts/stamp-build.mjs [file to write]
import {writeFileSync} from 'fs';
import {execFileSync} from 'child_process';
import {fileURLToPath} from 'url';

// "2026-12-22.0633-c07d95c": when it was deployed (Central time) and the commit it was built from.
export function buildId(when, sha = '') {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(when).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}.${p.hour}${p.minute}` + (/^[0-9a-f]{7,}$/i.test(sha) ? '-' + sha.slice(0, 7) : '');
}
function commit() {
  if (process.env.WORKERS_CI_COMMIT_SHA) return process.env.WORKERS_CI_COMMIT_SHA;   // set by Cloudflare's builds
  try { return execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).trim(); } catch (e) { return ''; }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.env.WRANGLER_COMMAND === 'dev') console.log('wrangler dev: version left as is');   // keeps a local checkout clean
  else {
    const id = buildId(new Date(), commit());
    writeFileSync(process.argv[2] || fileURLToPath(new URL('../public/build.js', import.meta.url)), `export const BUILD = '${id}';\n`);
    console.log('version ' + id);
  }
}
