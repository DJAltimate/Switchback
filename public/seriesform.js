// One registration form for a whole series: an event's Setup can link its form to the series. Saving a linked event's
// form copies it (and the "new form" switch) to the series' other linked dates, so every date asks the same questions
// and drivers can register for several dates at once. Unticking the link on one date lets that date differ.
import {contestSeriesId, seriesById} from './orgs.js';
import {formKey, classIn} from './lib/multidate.js';
import {scaleOn} from './lib/fit.js';
import {formOf} from './forms.js';
import {ask} from './lib/ask.js';
let G = {};
export function initSeriesForm(g) { G = g; }   // {db, esc, toast, contests} (esc and toast are getters)
const siblings = D => { const sid = contestSeriesId(D); return sid ? (G.contests() || []).filter(c => c.id !== D._cid && c.compId === D.compId && contestSeriesId(c) === sid) : []; };

export function seriesFormHTML(D) {
  const s = seriesById(contestSeriesId(D))?.series; if (!s) return '';
  const linked = siblings(D).filter(c => c.formLinked);
  return `<div class="card"><label class="f" style="margin-top:0"><input type="checkbox" data-p="formLinked" ${D.formLinked ? 'checked' : ''}> Same form on every date of ${G.esc(s.name)}</label>
    <p class="sub">Linked dates share one form, so drivers can register for several dates at once. Saving this date\u2019s form copies it to the other linked dates. Untick to give this date its own form.${linked.length ? ` Linked now: ${G.esc(linked.map(c => c.name).join(', '))}.` : ''}</p></div>`;
}
// The form's switches, copied along with it: the new form, and only listing trucks of the right scale.
const same = (a, b) => !!a.regNew === !!b.regNew && !!a.scaleOnly === !!b.scaleOnly && (a.classes || []).every(k => { const o = classIn(k, b); return !o || scaleOn(a, k) === scaleOn(b, o); });
// Another date's classes, each with the switch its class has on this date.
const withScale = (to, from) => (to.classes || []).map(({scaleOnly: _, ...k}) => { const o = classIn(k, from); return typeof o?.scaleOnly === 'boolean' ? {...k, scaleOnly: o.scaleOnly} : k; });
// After Setup saves event `now` (was `before`): copy its form to the other linked dates when it changed.
export async function afterSetupSave(cid, now, before) {
  if (!now.formLinked) return;
  const D = {...now, _cid: cid}, others = siblings(D).filter(c => c.formLinked), key = formKey(formOf(now));
  const differ = others.filter(c => formKey(formOf(c)) !== key || !same(c, now));
  if (!differ.length || (before?.formLinked && formKey(formOf(before)) === key && same(before, now) && differ.every(c => formKey(formOf(c)) === formKey(formOf(before))))) return;
  const go = await ask({title: 'Update the other linked dates?', message: `Copy this registration form and its switches to ${differ.map(c => c.name).join(', ')}? Answers drivers already gave stay as they are.`, ok: 'Copy to linked dates', cancel: 'Not now', input: false});
  if (!go) return;
  for (const c of differ) await G.db().set('contests/' + c.id, {regForm: JSON.parse(JSON.stringify(formOf(now))), regNew: !!now.regNew, scaleOnly: !!now.scaleOnly, ...(same(c, {...now, regNew: c.regNew}) ? {} : {classes: withScale(c, now)})});
  G.toast(`Form copied to ${differ.length} linked date${differ.length === 1 ? '' : 's'}.`);
}
