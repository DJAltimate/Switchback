// Choosing who a prize is from: the sponsor and co-sponsor fields of the prize editor, and "Change sponsor for some",
// which moves some of a common prize's class places to another sponsor. Those places keep following the common prize for
// everything else (prize.ownSponsor, see commonprizes.js).
import {PLACES} from './lib/prizes.js';
import {creditText, sponsorFields, MAX_CO} from './lib/credit.js';
import {sponsorsOf, sponsorById, safeUrl, makeName} from './sponsors.js';
import {boxId, ticked, moveTo} from './commonprizes.js';
const $ = s => document.querySelector(s);
const ord = n => ['', '1st', '2nd', '3rd'][n] || n + 'th';

// The fields. p = the prize being edited. Typed values are set by wireSponsor, never pasted into the markup.
export function sponsorSelect(p, compId, esc) {
  return `<label class="f2">Sponsor<select id="pz_sid"><option value="">None</option>${sponsorsOf(compId).map(s => `<option value="${esc(s.id)}" ${p.sponsorId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}<option value="_other" ${!p.sponsorId && p.sponsor ? 'selected' : ''}>Other (type a name)</option></select></label>`;
}
export function sponsorMore(p, compId, esc) {
  const co = p.cosponsors || [], list = sponsorsOf(compId);
  return `<div id="pz_other"><div class="row wrap"><label class="f2">Sponsor name<input type="text" id="pz_sp" maxlength="80" placeholder="Hobby Shop X"></label><label class="f2">Website<input type="url" id="pz_url" placeholder="https://"></label></div></div>
    <details id="pz_cob" class="cosp" ${co.length ? 'open' : ''}><summary><b>Co-sponsors</b> <span class="muted">(optional)</span></summary>
      <p class="sub">Credited next to the sponsor, for example whoever gave the filament. The sponsor above is still the one who makes the prize and gets the reminders.</p>
      ${list.map(s => `<label class="cospl" data-co="${esc(s.id)}"><input type="checkbox" value="${esc(s.id)}" ${co.some(x => x.id === s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}
      <label class="f2">${list.length ? 'Someone else' : 'Co-sponsor name'}<input type="text" id="pz_co" maxlength="80" placeholder="Type a name"></label></details>`;
}
export function wireSponsor(p) {
  const co = p.cosponsors || [];
  if (!p.sponsorId) { $('#pz_sp').value = p.sponsor || ''; $('#pz_url').value = p.sponsorUrl || ''; }
  $('#pz_co').value = co.find(x => !x.id)?.name || '';
  const sync = () => { const v = $('#pz_sid').value; $('#pz_other').hidden = v !== '_other'; $('#pz_cob').hidden = !v;
    document.querySelectorAll('#pz_cob [data-co]').forEach(l => { l.hidden = l.dataset.co === v; }); };   // the sponsor can't be their own co-sponsor
  $('#pz_sid').addEventListener('change', sync); sync();
}
// What's chosen, as prize fields; or {error}. was = the prize as it was, whose co-sponsors no longer on the Sponsors page stay.
export function readSponsor(compId, was) {
  const sid = $('#pz_sid').value, sp = sid && sid !== '_other' ? sponsorById(compId, sid) : null;
  // A sponsor since deleted, or a list that hasn't loaded, isn't in the menu; the menu then shows None.
  const main = sp ? {sponsorId: sp.id, sponsor: sp.name, sponsorUrl: safeUrl(sp.url)} : sid === '_other' ? {sponsorId: '', sponsor: $('#pz_sp').value.trim().slice(0, 80), sponsorUrl: safeUrl($('#pz_url').value.trim())} : {sponsorId: '', sponsor: '', sponsorUrl: ''};
  if (!main.sponsor) return {...main, cosponsors: null};
  const co = [...document.querySelectorAll('#pz_cob [data-co] input:checked')].filter(x => x.value !== sid).map(x => sponsorById(compId, x.value)).filter(Boolean).map(s => ({id: s.id, name: s.name, url: safeUrl(s.url)}));
  (was?.cosponsors || []).filter(x => x.id && x.id !== sid && !sponsorById(compId, x.id)).forEach(x => co.push(x));
  const typed = $('#pz_co').value.trim().slice(0, 80);
  if (typed && ![main.sponsor, ...co.map(x => x.name)].some(n => n.toLowerCase() === typed.toLowerCase())) co.push({id: '', name: typed, url: was?.cosponsors?.find(x => !x.id && x.name === typed)?.url || ''});
  if (co.length > MAX_CO) return {error: `Choose up to ${MAX_CO} co-sponsors.`};
  return {...main, cosponsors: co.length ? co : null};
}

// ---------- change sponsor for some of a common prize ----------
export function sponsorSome(g, {classes, prizes, compId, esc, db, cid, toast}) {
  const ov = document.createElement('div'); ov.className = 'modal'; ov.id = 'pzs';
  const rows = classes.map(k => [k, PLACES.map(pl => ({pl, p: ticked(g, k.id, pl) && prizes().find(x => x.id === boxId(g.id, k.id, pl))})).filter(x => x.p)]).filter(x => x[1].length);
  if (!rows.length) return toast('Tick the class places that get this prize first.');
  ov.innerHTML = `<div class="modalbox" role="dialog" aria-modal="true" aria-labelledby="ps_h"><h2 id="ps_h" style="margin-top:0">Change sponsor for some</h2>
    <p class="sub">Tick the ones that go to a different sponsor. The rest stay as they are, and the ones you change still follow every other edit to <b>${esc(g.title)}</b>.</p>
    ${rows.map(([k, xs]) => `<div class="sec">${esc(k.name)}</div>${xs.map(({pl, p}) => `<label class="picck pscho"><input type="checkbox" value="${esc(p.id)}"><span><b>${ord(pl)}</b> <span class="sub">${esc(creditText(p) || 'No sponsor')}${p.make?.needed ? ' \u00b7 ' + esc(makeName(p.make.status)) : ''}</span></span></label>`).join('')}`).join('')}
    <h3>Give the ticked ones to</h3>
    <label class="picck"><input type="checkbox" id="ps_back"><span>Back to the common prize\u2019s sponsor <span class="sub">(${esc(creditText(g) || 'none')})</span></span></label>
    <div id="ps_pick"><div class="row wrap">${sponsorSelect({}, compId, esc)}</div>${sponsorMore({}, compId, esc)}</div>
    <div id="ps_msg" role="alert"></div>
    <div class="row" style="margin-top:14px"><button class="btn pri" id="ps_save">Change sponsor</button><button class="btn" id="ps_no">Cancel</button></div></div>`;
  document.body.appendChild(ov); wireSponsor({});
  const picked = () => [...ov.querySelectorAll('.pscho input:checked')].map(x => x.value), msg = t => { $('#ps_msg').innerHTML = t ? `<div class="note">${esc(t)}</div>` : ''; };
  ov.addEventListener('change', () => { $('#ps_pick').hidden = $('#ps_back').checked; const n = picked().length; $('#ps_save').textContent = n ? `Change sponsor for ${n}` : 'Change sponsor'; msg(''); });
  $('#ps_no').addEventListener('click', () => ov.remove());
  $('#ps_save').addEventListener('click', async () => {
    const ids = picked(), back = $('#ps_back').checked; if (!ids.length) return msg('Tick at least one class place.');
    if (!back && !$('#pz_sid').value) return msg('Choose the sponsor.');
    const f = back ? sponsorFields(g) : readSponsor(compId); if (f.error) return msg(f.error);
    if (!back && !f.sponsor) return msg('Type the sponsor\u2019s name.');
    $('#ps_save').disabled = true;
    try {
      const ps = ids.map(id => prizes().find(p => p.id === id)).filter(Boolean);   // as they are now, not when this opened
      await db.batch(ps.map(p => ({path: `contests/${cid}/prizes/${p.id}`, update: {...moveTo(p, g, f), ts: Date.now()}})));
      ov.remove(); toast(`${ps.length} prize${ps.length === 1 ? ' is' : 's are'} now from ${creditText(f) || 'no sponsor'}.`);
    } catch (x) { $('#ps_save').disabled = false; msg('Could not save: ' + (x?.message || x)); }
  });
}
