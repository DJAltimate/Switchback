// A truck's setup log. Pure functions, tested in Node. Each entry is what the truck ran from its date until the next
// entry: {date, tires, battery, motor, weight, other}. Results are matched to setups by the event's date.
import {summary, MIN_RUNS} from './driverstats.js';

export const SETUP_FIELDS = [['tires', 'Tires and wheels'], ['battery', 'Battery'], ['motor', 'Motor and gearing'], ['weight', 'Weight'], ['other', 'Anything else']];
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

// A clean entry from the form, or a string saying what's wrong.
export function setupRecord(f) {
  if (!/^\d{4}-\d\d-\d\d$/.test(f.date || '')) return 'Pick the date this setup starts.';
  const out = {date: f.date}; SETUP_FIELDS.forEach(([k]) => { out[k] = String(f[k] || '').trim().slice(0, 120); });
  return SETUP_FIELDS.some(([k]) => out[k]) ? out : 'Fill in at least one part of the setup.';
}
// The log with an entry added or changed. was = the date it had before an edit. One setup per date.
export const saveSetup = (log, rec, was = '') => [...(log || []).filter(x => x.date !== rec.date && x.date !== was), rec].sort((a, b) => a.date.localeCompare(b.date)).slice(-100);

// Newest first: each setup with its results, what changed from the one before, and whether it did better. better is
// 'yes', 'no' or 'same' going by field beaten, or '' until both setups have enough runs.
export function setupRows(log, lines) {
  const l = [...(log || [])].sort((a, b) => a.date.localeCompare(b.date));
  const rows = l.map((s, i) => ({...s, to: l[i + 1]?.date || '', s: summary(lines.filter(x => x.date >= s.date && (!l[i + 1] || x.date < l[i + 1].date)))}));
  rows.forEach((r, i) => {
    const p = rows[i - 1]; r.changed = p ? SETUP_FIELDS.filter(([k]) => norm(r[k]) !== norm(p[k])).map(([k]) => ({k, was: p[k] || ''})) : [];
    r.better = !p || r.s.runs < MIN_RUNS || p.s.runs < MIN_RUNS || r.s.field == null || p.s.field == null ? '' : r.s.field > p.s.field ? 'yes' : r.s.field < p.s.field ? 'no' : 'same';
  });
  return rows.reverse();
}
