import {GOAL_TYPES, MAX_GOALS, goalType, goalTitle, goalRecord, goalProgress, suggest, isOpen} from './lib/goals.js';
import {SETUP_FIELDS, setupRecord, saveSetup, setupRows} from './lib/setups.js';
// The Goals page (#/me/goals) and each truck's setup log (on its history page). mystats.js loads the results and draws
// the pages; this file has the two parts a driver types in. Both are private to the account:
//   profiles/{uid}/private/goals = {list: [goal]}; profiles/{uid}/private/setup_{carId} = {log: [entry]}
let G = {}, H = {}, FORM = null;   // FORM = the one open form: {kind: 'goal' | 'setup', ...}
const $ = s => document.querySelector(s), esc = s => G.esc(s);
const goalsPath = uid => `profiles/${uid}/private/goals`, setupPath = (uid, id) => `profiles/${uid}/private/setup_${id}`;
const read = p => G.db().get(p).then(x => x || {}).catch(() => null);   // null = didn't load, so nothing may be saved over it
export const loadGoals = async uid => { const d = await read(goalsPath(uid)); return d && (d.list || []); };
export const loadSetups = async (uid, carId) => { const d = await read(setupPath(uid, carId)); return d && (d.log || []); };
export const formOpen = () => !!FORM && !!$('.gs-form');
export const closeForm = () => { FORM = null; };

// host: {data(): the page's data, draw(), driver(): {key, lines}}
export function initGoalSetup(deps, host) {
  G = deps; H = host;
  document.addEventListener('click', e => { const t = e.target.closest('[data-gsa]'); if (t && H.data()) act(t.dataset.gsa, t); });
  document.addEventListener('change', e => { if (e.target.id === 'gs_type') { FORM.type = e.target.value; FORM.season = $('#gs_season')?.value || ''; H.draw(); $('#gs_type')?.focus(); } });
}
function save(path, doc, undo) { G.db().setQuiet(path, doc, false).catch(e => { undo(); H.draw(); G.toast('Couldn\u2019t save: ' + (e?.message || e)); }); }
function act(a, t) {
  const D = H.data();
  if (a === 'cancel') { FORM = null; H.draw(); }
  else if (a === 'goaladd') { FORM = {kind: 'goal', type: 'gate', season: G.seasonsNow()[0]?.id || ''}; H.draw(); $('#gs_type')?.focus({preventScroll: true}); }
  else if (a === 'goalsave') {
    const r = goalRecord({id: 'g' + Date.now().toString(36), driver: H.driver().key, type: $('#gs_type').value, target: $('#gs_target')?.value, season: $('#gs_season')?.value || '', from: G.today()});
    if (typeof r === 'string') { G.toast(r); return; }
    const was = D.goals; D.goals = [...was, r].slice(-100); FORM = null; H.draw(); save(goalsPath(D.uid), {list: D.goals}, () => { D.goals = was; });
  } else if (a === 'goaldel') {
    const was = D.goals, g = was.find(x => x.id === t.dataset.id); if (!g) return;
    const put = l => { D.goals = l; H.draw(); save(goalsPath(D.uid), {list: l}, () => {}); }; put(was.filter(x => x !== g));
    G.toast('Goal removed.', async () => { const l = await loadGoals(D.uid); if (!l) throw new Error('no connection'); const now = H.data(); await G.db().setQuiet(goalsPath(D.uid), {list: [...l, g]}, false); if (now?.goals) { now.goals = [...l, g]; H.draw(); } });
  } else if (a === 'setadd' || a === 'setedit') {
    const x = a === 'setedit' ? D.setups.find(s => s.date === t.dataset.d) : D.setups.at(-1); if (a === 'setedit' && !x) return;
    FORM = {kind: 'setup', was: a === 'setedit' ? x.date : '', v: {...x, date: a === 'setedit' ? x.date : G.today()}}; H.draw(); $('#gs_date')?.scrollIntoView({block: 'center'});
  } else if (a === 'setsave') {
    const r = setupRecord({date: $('#gs_date').value, ...Object.fromEntries(SETUP_FIELDS.map(([k]) => [k, $('#gs_' + k).value]))}); if (typeof r === 'string') { G.toast(r); return; }
    if (r.date !== FORM.was && D.setups.some(s => s.date === r.date)) { G.toast('There\u2019s already a setup for that date. Edit that one, or pick another date.'); return; }
    const was = D.setups; D.setups = saveSetup(was, r, FORM.was); FORM = null; H.draw(); save(setupPath(D.uid, D.carId), {log: D.setups}, () => { D.setups = was; });
  } else if (a === 'setdel') {
    const x = D.setups.find(s => s.date === FORM?.was); if (!x) return;
    const put = l => { D.setups = l; H.draw(); save(setupPath(D.uid, D.carId), {log: l}, () => {}); }; FORM = null; put(D.setups.filter(s => s !== x));
    G.toast('Setup removed.', async () => { const l = await loadSetups(D.uid, D.carId); if (!l) throw new Error('no connection'); const all = saveSetup(l, x), now = H.data(); await G.db().setQuiet(setupPath(D.uid, D.carId), {log: all}, false); if (now?.setups && now.carId === D.carId) { now.setups = all; H.draw(); } });
  }
}
const failed = '<p class="note">This didn\u2019t load. Check your connection and open the page again.</p>';

const STATE = {reached: ['Reached', ''], on: ['On track', ''], going: ['Not there yet', 'w'], missed: ['Missed', 'w'], none: ['Just started', 'w']};
export function goalsHTML(goals, seasons) {
  if (!goals) return failed;
  const {key, lines} = H.driver(), list = goals.filter(g => g.driver === key).map(g => ({g, p: goalProgress(g, lines, g.season ? seasons[g.season] || {over: G.seasonOver(g.season), held: []} : null)}));
  const open = list.filter(x => isOpen(x.p.state)), done = list.filter(x => !isOpen(x.p.state)).reverse();
  const card = ({g, p}) => `<div class="card gs-goal"><div class="row"><b class="grow">${esc(goalTitle(g))}</b><span class="pill ${STATE[p.state][1]}">${STATE[p.state][0]}</span></div>
    <div class="sub">${g.season ? esc(G.seasonName(g.season) || 'Season') : 'No end date'}</div><div class="bdg-p"><i style="width:${Math.round((p.share || 0) * 100)}%"></i></div>
    <div class="row"><span class="grow">${esc(p.text)}</span><button class="linkbtn sub" data-gsa="goaldel" data-id="${esc(g.id)}">Remove</button></div>
    ${p.steps.length > 1 ? `<div class="sub gs-steps">${p.steps.map(s => `<span>${esc(s.event)}: <b>${s.v}</b></span>`).join('')}</div>` : ''}</div>`;
  const full = open.length >= MAX_GOALS;
  return `${open.map(card).join('') || (FORM ? '' : '<div class="card"><p><b>No goals yet.</b></p><p class="sub">Pick something to work on, like fewer gate touches. Progress updates once each event\u2019s results are final.</p></div>')}
    ${FORM?.kind === 'goal' && !full ? goalForm(lines) : full ? `<p class="sub">You can have ${MAX_GOALS} goals going at once. Remove one to add another.</p>` : '<p><button class="btn pri" data-gsa="goaladd">+ Add a goal</button></p>'}
    ${done.length ? `<h2>Finished goals</h2>${done.map(card).join('')}` : ''}`;
}
function goalForm(lines) {
  const t = goalType(FORM.type), ss = G.seasonsNow(), avg = t.kind === 'avg' && lines.length ? t.value(lines) : null;
  const what = t.kind === 'count' ? 'How many?' : t.low ? `Target: this many ${t.unit}, or fewer` : 'Target: this % of the field, or more';
  return `<div class="card gs-form"><h3>New goal</h3><label class="f" for="gs_type">Goal</label><select id="gs_type">${GOAL_TYPES.filter(x => x.kind !== 'every' || ss.length).map(x => `<option value="${x.id}" ${x.id === t.id ? 'selected' : ''}>${x.label}</option>`).join('')}</select>
    ${t.kind === 'every' ? '' : `<label class="f" for="gs_target">${what}</label><input id="gs_target" type="number" inputmode="decimal" min="0" max="${t.max}" step="${t.step || 1}" value="${suggest(t.id, lines)}">${avg == null ? '' : `<p class="sub">Your average so far is ${Math.round(avg * 10) / 10}.</p>`}`}
    ${ss.length ? `<label class="f" for="gs_season">For</label><select id="gs_season">${ss.map(s => `<option value="${esc(s.id)}" ${s.id === FORM.season ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}${t.kind === 'every' ? '' : `<option value="" ${FORM.season ? '' : 'selected'}>No end date (counts from today)</option>`}</select>` : ''}
    <p class="row"><button class="btn pri" data-gsa="goalsave">Save goal</button><button class="btn" data-gsa="cancel">Cancel</button></p></div>`;
}

const day = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'});
export function setupHTML(log, lines, mine) {
  if (!log) return `<h2>Setup log</h2>${failed}`; if (!mine && !log.length) return '';
  const rows = setupRows(log, lines), form = FORM?.kind === 'setup';
  const res = s => s.runs ? `${s.runs} run${s.runs === 1 ? '' : 's'}${s.others ? ` \u00b7 beat ${s.beat} of ${s.others}` : ''} \u00b7 ${Math.round(s.penaltyPerRun * 10) / 10} penalty points per run` : 'No results with this setup yet';
  const verdict = {yes: 'Beat more of the field than the setup before.', no: 'Beat less of the field than the setup before.', same: 'Even with the setup before.'};
  return `<h2>Setup log</h2>${rows.length || form ? '' : '<div class="card"><p class="sub">Write down the tires, battery, motor and weight you run. When you change something, add a new setup, and you\u2019ll see your results before and after. Only you can see it, and it stays with you if you sell the truck.</p></div>'}
    ${form ? setupForm() : mine ? `<p><button class="btn${rows.length ? '' : ' pri'}" data-gsa="setadd">${rows.length ? '+ New setup' : '+ Add your setup'}</button></p>` : ''}
    ${rows.map(r => `<div class="card gs-set"><div class="row"><b class="grow">${r.to ? `${day(r.date)} to ${day(r.to)}` : `Since ${day(r.date)}`}</b>${mine && !form ? `<button class="btn sm" data-gsa="setedit" data-d="${r.date}">Edit</button>` : ''}</div>
      ${SETUP_FIELDS.map(([k, l]) => { const c = r.changed.find(x => x.k === k); return r[k] || c ? `<div class="gs-f"><span class="sub">${l}</span><span>${esc(r[k] || 'None')}${c ? ` <span class="pill">changed</span><span class="sub ms-block">was ${esc(c.was || 'not written down')}</span>` : ''}</span></div>` : ''; }).join('')}
      <div class="gs-res">${res(r.s)}${r.better ? `<span class="ms-block"><b>${verdict[r.better]}</b></span>` : ''}</div></div>`).join('')}
    ${rows.length > 1 && !rows[0].better ? '<p class="sub">Two setups are compared once each has 3 runs.</p>' : ''}`;
}
function setupForm() {
  const v = FORM.v, hint = {tires: 'e.g. 1.0 inch, soft compound', battery: 'e.g. 2S 350 mAh', motor: 'e.g. stock motor, brass gears', weight: 'e.g. 14 g on the front axle', other: 'e.g. shocks, links, ride height'};
  return `<div class="card gs-form"><h3>${FORM.was ? 'Edit setup' : 'New setup'}</h3><label class="f" for="gs_date">Used from</label><input id="gs_date" type="date" value="${esc(v.date)}"><p class="sub">Events on or after this date count for this setup, until the next one.</p>
    ${SETUP_FIELDS.map(([k, l]) => `<label class="f" for="gs_${k}">${l}</label><input id="gs_${k}" maxlength="120" value="${esc(v[k] || '')}" placeholder="${hint[k]}">`).join('')}
    <p class="row wrap"><button class="btn pri" data-gsa="setsave">Save setup</button><button class="btn" data-gsa="cancel">Cancel</button>${FORM.was ? '<button class="btn warn" data-gsa="setdel">Remove</button>' : ''}</p></div>`;
}
