// "First time competing?" at the check-in desk, and what the results card needs to count first-time drivers.
import {formOf} from './forms.js';
import {firstTimeOf, racers, unasked} from './lib/firsttime.js';
import {kidName} from './lib/youth.js';
import {eventStart} from './lib/regwindow.js';
let G = {};
export function initFirstTime(g) { G = g;
  document.addEventListener('click', e => { const t = e.target.closest?.('[data-ft]'); if (t) save(t).catch(x => G.toast('Could not save: ' + (x.message || x))); });
}
// Only events whose form asks about previous events count first-timers; an organizer can take the question out.
export const formAsks = F => (F.fields || []).some(f => f.id === 'prev');
export const asksFirst = c => formAsks(formOf(c));
export const toAsk = () => (asksFirst(G.ST().c) ? (G.ST().entries || []).filter(e => e.present && unasked(e).length) : []);

export function firstTimeBit(e) {
  const l = asksFirst(G.ST().c) ? racers(e) : []; if (!l.length) return '';
  const b = (kid, v, on) => `<button data-ft="${v}" data-id="${G.esc(e.id)}" data-kid="${kid ?? ''}" class="${on ? 'on' : ''}" aria-pressed="${on}">${v ? 'Yes' : 'No'}</button>`;
  return `<div class="ftime" data-job="present"><b>First time competing with us?</b>${l.map(kid => { const a = firstTimeOf(e, kid); return `<div class="row"><span class="grow">${G.esc(kid === null ? e.name : kidName(e, kid))}${a === null ? ' <span class="pill w">not asked</span>' : ''}</span><span class="seg">${b(kid, 1, a === true)}${b(kid, 0, a === false)}</span></div>`; }).join('')}</div>`;
}
async function save(t) {
  const S = G.ST(), e = S.entries.find(x => x.id === t.dataset.id), v = t.dataset.ft === '1'; if (!e) return;
  const kid = t.dataset.kid === '' ? null : Number(t.dataset.kid);
  await G.db().set(`contests/${S.cid}/entries/${e.id}`, kid === null ? {firstTime: v} : {kidFirst: Array.from({length: Number(e.young) || 0}, (_, j) => (j === kid ? v : e.kidFirst?.[j] ?? null))});
}

// Everyone in the final results of this competition's earlier events (driver keys, see lib/season.js). Read once per event.
const EARLIER = {};
export async function earlierDrivers(c) {
  const day = eventStart(c); if (!c.compId || !day) return new Set();
  for (let i = 0; i < 40 && !G.contests(); i++) await new Promise(r => setTimeout(r, 200));
  if (!G.contests()) throw new Error('events not loaded');
  const before = G.contests().filter(x => x.id !== c.id && x.compId === c.compId && eventStart(x) && eventStart(x) < day && Object.values(x.prizeFinal || {}).some(Boolean));
  const key = c.id + '|' + before.map(x => x.id).sort().join();
  if (!EARLIER[key]) EARLIER[key] = new Set((await Promise.all(before.map(x => G.db().list(`contests/${x.id}/results`)))).flat().flatMap(d => (d.rows || []).map(r => r.driver)));
  return EARLIER[key];
}
