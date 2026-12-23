// Keeps the app from going live before its database rules (firestore.rules).
// GitHub publishes the rules once their tests pass; Cloudflare publishes the app by itself. So GitHub adds a mark made from
// the rules file to the copy it publishes, and Cloudflare's deploy waits until the database answers to that mark.
// The rules let anyone ask for rulesVersion/{mark}, which never exists: 404 = these rules are live, 403 = not yet.
// When a merge doesn't change the rules, the mark is already there and nothing waits.
//   node scripts/rules-live.mjs stamp   add the mark to firestore.rules (GitHub, just before publishing; never commit it)
//   node scripts/rules-live.mjs wait    wait for it (wrangler.jsonc, before every deploy; only does something on main)
// In an emergency, add the build variable SKIP_RULES_WAIT=1 in Cloudflare to deploy without waiting.
import {createHash} from 'crypto';
import {readFileSync, writeFileSync} from 'fs';
import {fileURLToPath} from 'url';
const FILE = new URL('../firestore.rules', import.meta.url), LIST = /(allow get: if v in \[)('contacts', 'answers')\];/;
export const PROJECT = 'switchback-f1c93', LIMIT = 12 * 60e3, EVERY = 5e3;

export const markOf = rules => 'r' + createHash('sha256').update(rules.replace(/\r\n/g, '\n')).digest('hex').slice(0, 20);
export function stamped(rules) {
  if (!LIST.test(rules)) throw new Error('firestore.rules: the rulesVersion list was not found (or is already marked).');
  return rules.replace(LIST, `$1$2, '${markOf(rules)}'];`);
}
// Only Cloudflare's build of main puts the app live; previews, local runs and tests never wait.
export const shouldWait = env => env.WORKERS_CI === '1' && env.WORKERS_CI_BRANCH === 'main' && env.SKIP_RULES_WAIT !== '1';

export async function waitFor(mark, {get = fetch, sleep = ms => new Promise(r => setTimeout(r, ms)), now = Date.now, limit = LIMIT, log = console.log} = {}) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/rulesVersion/${mark}`, began = now();
  for (let said = false, last = ''; ; said = true) {
    try { const r = await get(url, {signal: AbortSignal.timeout(10e3)}); if (r.status === 404) { log('database rules are live'); return true; } last = 'answer ' + r.status; } catch (e) { last = e.message; }
    if (!said) log('waiting for GitHub to publish the database rules...');
    if (now() - began >= limit) { log(`The database rules for this version aren't live (${last}), so the app was not updated. Check "Tests and Firestore rules" under Actions on GitHub, then retry this build.`); return false; }
    await sleep(EVERY);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rules = readFileSync(FILE, 'utf8');
  if (process.argv[2] === 'stamp') { writeFileSync(FILE, stamped(rules)); console.log('marked ' + markOf(rules)); }
  else if (process.argv[2] === 'wait') { if (!shouldWait(process.env)) console.log('not the live app: no wait for the rules'); else if (!await waitFor(markOf(rules))) process.exit(1); }
  else { console.error('Use: rules-live.mjs stamp | wait'); process.exit(1); }
}
