// Walk-ins at the check-in desk: people without an account (or a phone). Staff add them and their classes; from there
// they are checked in, paid, teched, called and scored like everyone else.
import {addEntry, moveEntry, moveRuns, lastEntry} from './lib/moveentry.js';
import {kidName, nick} from './lib/youth.js';
import {asksFirst} from './firsttime.js';
let G = {};
const esc = s => G.esc(s), MAXKIDS = 5;
export function initWalkins(deps) { G = deps; }

// Asks who is driving. 12 and under go under a parent or guardian, as on the registration form: nickname only.
function askWho() {
  return new Promise(done => {
    const ov = document.createElement('div'); ov.className = 'modal'; let n = 0, names = [], ok = false, firsts = []; const askFirst = asksFirst(G.ST().c);
    const kids = () => { ov.querySelector('#wk_names').innerHTML = !n ? '' : `<label class="tick"><input type="checkbox" id="wk_ok" ${ok ? 'checked' : ''}> The parent agrees to show their first name or nickname on the scoreboard and results</label>
      ${ok ? '' : `<p class="sub">Without this, they show as Youth Driver 1${n > 1 ? ', 2\u2026' : ''}.</p>`}
      ${ok || askFirst ? Array.from({length: n}, (_, j) => `<div class="row kidnick"><span>Youth Driver ${j + 1}</span>${ok ? `<input type="text" maxlength="20" data-wkn="${j}" value="${esc(names[j] || '')}" placeholder="First name or nickname" autocomplete="off">` : ''}${askFirst ? `<label class="tick"><input type="checkbox" data-wkf="${j}" ${firsts[j] ? 'checked' : ''}> First time competing with us</label>` : ''}</div>`).join('') : ''}`; };
    ov.innerHTML = `<div class="modalbox" role="dialog" aria-modal="true" aria-label="Add a walk-in" style="max-width:480px"><h3 style="margin-top:0">Add a walk-in</h3>
      <label class="f" for="wk_name">First and last name</label><input type="text" id="wk_name" maxlength="80" placeholder="Jamie Smith" autocomplete="off">
      <label class="f">Age</label><div class="radio"><label><input type="radio" name="wk_age" value="a"> 18 or older</label><label><input type="radio" name="wk_age" value="t"> 13 to 17</label></div>
      ${askFirst ? '<label class="tick"><input type="checkbox" id="wk_first"> First time competing with us</label>' : ''}
      <p class="sub"><b>Driver 12 or under?</b> Put the parent or guardian above, and add the child here.</p>
      <div id="wk_kids"><label class="f" for="wk_n">Youth drivers 12 and under</label><select id="wk_n">${Array.from({length: MAXKIDS + 1}, (_, i) => `<option>${i}</option>`).join('')}</select><div id="wk_names"></div></div>
      <div class="note warnline" id="wk_err" role="alert" hidden></div>
      <div class="row" style="margin-top:12px"><button class="btn" data-wk="x">Cancel</button><button class="btn pri" data-wk="ok">Add</button></div></div>`;
    const q = s => ov.querySelector(s), end = v => { ov.remove(); done(v); }, err = t => { q('#wk_err').textContent = t; q('#wk_err').hidden = false; };
    ov.addEventListener('input', e => { if (e.target.dataset.wkn) names[Number(e.target.dataset.wkn)] = e.target.value; });
    ov.addEventListener('change', e => {
      if (e.target.dataset.wkf) firsts[Number(e.target.dataset.wkf)] = e.target.checked;
      if (e.target.name === 'wk_age') { const teen = e.target.value === 't'; q('#wk_kids').hidden = teen; if (teen) { n = 0; q('#wk_n').value = '0'; kids(); } }
      if (e.target.id === 'wk_n') { n = Number(e.target.value); kids(); }
      if (e.target.id === 'wk_ok') { ok = e.target.checked; kids(); }
    });
    ov.addEventListener('keydown', e => { if (e.key === 'Escape') end(null); if (e.key === 'Enter' && e.target.id === 'wk_name') { e.preventDefault(); add(); } });
    ov.addEventListener('click', e => { const a = e.target.dataset?.wk; if (a === 'x') end(null); if (a === 'ok') add(); });
    const add = () => {
      const name = q('#wk_name').value.replace(/\s+/g, ' ').trim(), age = q('[name=wk_age]:checked')?.value;
      if (name.length < 2) return err('Type their name.'); if (!age) return err('Pick their age.');
      end({name, adult: age === 'a', kids: n, consent: !!(n && ok), names: n && ok ? Array.from({length: n}, (_, j) => nick(names[j])) : [],
        first: askFirst ? {firstTime: q('#wk_first').checked, ...(n ? {kidFirst: Array.from({length: n}, (_, j) => !!firsts[j])} : {})} : {}});
    };
    document.body.appendChild(ov); setTimeout(() => q('#wk_name').focus(), 30);
  });
}
export async function walkIn() {
  const w = await askWho(); if (!w) return;
  const S = G.ST(), id = 'walk-' + (Math.random().toString(36).slice(2, 8) + 'aaaa').slice(0, 6);
  await G.db().set(`contests/${S.cid}/entries/${id}`, {uid: id, name: w.name, email: '', heard: 'Walk-in', prev: false, setup: false, judge: 'no', adult: w.adult, young: w.kids, self: {}, kidCounts: {}, kidConsent: w.consent, kidNames: w.names, kidIds: Array.from({length: w.kids}, () => ''),
    ...w.first, counts: {}, ack: true, ts: Date.now(), present: false, free: 0}, false);
  S.open = {...(S.open || {}), [id]: true}; S.drvOpen = {...(S.drvOpen || {}), [id]: true};   // classes are the next step
  G.added(w.name);
}

// ---- Add/Remove Classes: one line per class, or per class and driver for a family ----
const people = e => [{w: '', label: e.name}, ...(e.self ? Array.from({length: Number(e.young) || 0}, (_, j) => ({w: String(j), label: kidName(e, j)})) : [])];
const kidOf = w => (w === '' || w === undefined ? null : Number(w));
const countOf = (e, k, kid) => G.slotsFor(e).filter(s => s.k.id === k && s.kid === kid).length;
export function classSteps(e, classes) {
  const ps = people(e), step = (k, p) => `<span class="step"><button data-a="dm" data-id="${esc(e.id)}" data-k="${esc(k.id)}" data-w="${p.w}" aria-label="Take ${esc(p.label)} out of ${esc(k.name)}">\u2212</button><b>${countOf(e, k.id, kidOf(p.w))}</b><button data-a="dp" data-id="${esc(e.id)}" data-k="${esc(k.id)}" data-w="${p.w}" aria-label="Add ${esc(p.label)} to ${esc(k.name)}">+</button></span>`;
  const row = (l, s, c = '') => `<div class="row clstep ${c}"><span>${l}</span>${s}</div>`;
  return classes.map(k => (ps.length < 2 ? row(esc(k.name), step(k, ps[0])) : `<div class="clfam"><b>${esc(k.name)}</b>${ps.map(p => row(esc(p.label), step(k, p))).join('')}</div>`)).join('') + '<div class="sub">The fee follows the driver\u2019s age. Tap a fee above to change it.</div>';
}
export async function addDriver(e, k, d, w) {
  const kid = kidOf(w), cid = G.ST().cid, i = d < 0 ? lastEntry(e, k, kid) : 0; if (i < 0) return;
  const r = d > 0 ? addEntry(e, k, kid) : moveEntry(e, k, i, null), all = G.slotsFor(e);
  const p = moveRuns(r.map, (c, n) => all.find(x => x.k.id === c && x.i === n)?.id, null, Object.fromEntries(G.ST().allRuns.map(x => [x.id, x])));
  if (p.busy) return G.toast(`${p.busy.display || 'This driver'} was already called or has run in this class, so they can\u2019t be taken out of it.`);
  const ee = {...e, ...r.entry}, at = r.map.find(m => !m.from)?.to;
  // Someone who is already here goes straight onto the list for tech and payment.
  if (at && e.present) { const s = G.slotsFor(ee).find(x => x.k.id === at.k && x.kid === kid && !x.run.uid); if (s) p.set[s.id] = G.baseRun(ee, {...s, run: {}, young: s.kid !== null || !e.adult}); }
  await G.db().batch([{path: `contests/${cid}/entries/${e.id}`, update: r.entry}, ...p.del.filter(id => !p.set[id]).map(id => ({path: `contests/${cid}/runs/${id}`, del: true})), ...Object.entries(p.set).map(([id, x]) => ({path: `contests/${cid}/runs/${id}`, set: x}))]);
}
