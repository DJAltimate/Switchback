// Saving Setup writes the whole event, from a screen that may have been open for hours. Anything someone else (or the
// server) changed meanwhile, and this person didn't touch, is kept as it is now. If both changed the same thing, this
// save wins. Pure logic, tested in Node.
import {stable} from './driverstats.js';
const same = (a, b) => (a === undefined || b === undefined ? a === b : stable(a) === stable(b)), copy = x => JSON.parse(JSON.stringify(x));
// Taken when the form opens: the event as saved, and the form made from it (which fills in some defaults).
export const setupBase = (saved, form) => ({saved: copy(saved), form: copy(form)});
export function mergeSetup(form, base, now) {
  const out = {...form}; if (!base || !now) return out;
  for (const k of new Set([...Object.keys(base.saved), ...Object.keys(now)])) {
    if (k === 'id' || same(now[k], base.saved[k]) || !same(form[k], base.form[k])) continue;
    if (now[k] === undefined) delete out[k]; else out[k] = copy(now[k]);
  }
  return out;
}
// What's typed in Setup but not saved yet. Something that already matches the saved event (the theme and sounds save by
// themselves) doesn't count, and neither does anything Setup never saves (skip) or keeps to itself (_cid, _pin).
export function unsavedKeys(form, base, now, skip = []) {
  if (!form || !base) return [];
  return [...new Set([...Object.keys(form), ...Object.keys(base.form)])]
    .filter(k => k !== 'id' && k[0] !== '_' && !skip.includes(k) && !same(form[k], base.form[k]) && !same(form[k], now?.[k]));
}
