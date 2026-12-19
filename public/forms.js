// Registration forms: what each event asks people when they register.
// Always included (not editable): name, email, the 13-or-older / parent-or-guardian confirmation, the 18+ fee question
// and the class picker. Organizers choose the rest: extra questions, the volunteer questions, and a question
// that earns a free entry. Forms can be saved as templates and reused for later events.
export const HEARD = ['Facebook (Post/Event/Group)', 'Word of Mouth/Friend', 'In Store at Fast & Fun Toy and Hobby', 'YouTube', 'Searched online', 'Other'];
export const FIELD_TYPES = {text: 'Short answer', textarea: 'Long answer', number: 'Number', select: 'Dropdown', radio: 'Multiple choice', checkbox: 'Yes / no checkbox', checkboxes: 'Checkboxes (pick several)'};
const withOptions = t => ['select', 'radio', 'checkboxes'].includes(t);

// The Mini Rock Rumble form, used for events that have no form of their own yet.
export const DEFAULT_FORM = {
  askYoung: true, maxYoung: 5, perClass: 1, classIntro: '',
  judge: true, judgeLabel: 'Would you be a fair, impartial judge? (Volunteers can earn a free entry)',
  setup: true, setupLabel: 'Can you help with setup the day or evening before? (Volunteers can earn a free entry)',
  freeAsk: false, freeAskLabel: '',
  fields: [
    {id: 'heard', type: 'select', label: 'How did you hear about this event?', options: HEARD, required: false},
    {id: 'prev', type: 'radio', label: 'Have you attended a previous event?', options: ['Yes', 'No'], required: true},
  ],
};
export const MINIMAL_FORM = {askYoung: false, maxYoung: 0, perClass: 1, classIntro: '', judge: false, judgeLabel: DEFAULT_FORM.judgeLabel, setup: false, setupLabel: DEFAULT_FORM.setupLabel, freeAsk: false, freeAskLabel: '', fields: []};
export const BUILT_IN_FORMS = [{id: 'b:mrr', name: 'Mini Rock Rumble (standard)', regForm: DEFAULT_FORM}, {id: 'b:min', name: 'Minimal (name, age and classes only)', regForm: MINIMAL_FORM}];
export const formOf = c => ({...DEFAULT_FORM, ...(c?.regForm || {}), fields: (c?.regForm?.fields ?? DEFAULT_FORM.fields)});
export const newFieldId = () => 'q' + Math.random().toString(36).slice(2, 7);

// ---------- the form people fill in ----------
export function fieldsHTML(form, answers, esc) {
  return (form.fields || []).map(f => {
    const v = answers?.[f.id], req = f.required ? ' <span class="req" aria-hidden="true">*</span>' : '', help = f.help ? `<div class="sub">${esc(f.help)}</div>` : '';
    const lab = `<label class="f" for="q_${f.id}">${esc(f.label)}${req}</label>${help}`;
    if (f.type === 'textarea') return lab + `<textarea id="q_${f.id}" data-q="${f.id}" rows="3" maxlength="1000">${esc(v || '')}</textarea>`;
    if (f.type === 'number') return lab + `<input type="number" id="q_${f.id}" data-q="${f.id}" value="${esc(v ?? '')}">`;
    if (f.type === 'select') return lab + `<select id="q_${f.id}" data-q="${f.id}"><option value=""></option>${(f.options || []).map(o => `<option ${v === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    if (f.type === 'radio') return `<label class="f">${esc(f.label)}${req}</label>${help}<div class="radio">${(f.options || []).map(o => `<label><input type="radio" name="q_${f.id}" data-q="${f.id}" value="${esc(o)}" ${v === o ? 'checked' : ''}> ${esc(o)}</label>`).join('')}</div>`;
    if (f.type === 'checkbox') return `<label class="f"><input type="checkbox" data-q="${f.id}" ${v ? 'checked' : ''}> ${esc(f.label)}${req}</label>${help}`;
    if (f.type === 'checkboxes') return `<label class="f">${esc(f.label)}${req}</label>${help}<div class="radio">${(f.options || []).map(o => `<label><input type="checkbox" data-q="${f.id}" data-multi="1" value="${esc(o)}" ${(v || []).includes(o) ? 'checked' : ''}> ${esc(o)}</label>`).join('')}</div>`;
    return lab + `<input type="text" id="q_${f.id}" data-q="${f.id}" maxlength="200" value="${esc(v || '')}">`;
  }).join('');
}
export function readAnswer(el, answers) {
  const id = el.dataset.q;
  if (el.dataset.multi) { const s = new Set(answers[id] || []); el.checked ? s.add(el.value) : s.delete(el.value); answers[id] = [...s]; }
  else if (el.type === 'checkbox') answers[id] = el.checked;
  else if (el.type === 'number') answers[id] = el.value === '' ? '' : Number(el.value);
  else answers[id] = el.value;
}
export function missingAnswers(form, answers) {
  return (form.fields || []).filter(f => f.required && (answers?.[f.id] === undefined || answers[f.id] === '' || answers[f.id] === false || (Array.isArray(answers[f.id]) && !answers[f.id].length))).map(f => f.label);
}
// Only keep answers to questions the form still asks, trimmed to a sane size.
export function cleanAnswers(form, answers) {
  const out = {};
  (form.fields || []).forEach(f => { const v = answers?.[f.id]; if (v === undefined || v === '') return;
    out[f.id] = Array.isArray(v) ? v.slice(0, 20).map(x => String(x).slice(0, 200)) : typeof v === 'string' ? v.slice(0, 1000) : v; });
  return out;
}
export function answersText(form, answers, esc) {
  return (form.fields || []).filter(f => answers?.[f.id] !== undefined && answers[f.id] !== '').map(f => {
    const v = answers[f.id]; return `<div><span class="sub">${esc(f.label)}</span> ${esc(Array.isArray(v) ? v.join(', ') : v === true ? 'Yes' : v === false ? 'No' : v)}</div>`; }).join('');
}

// ---------- the builder (Setup) ----------
export function builderHTML(form, esc, templates) {
  const p = k => `regForm.${k}`;
  return `<div class="card fb"><h3>Registration form</h3>
  <div class="rsbox"><label class="f" style="margin-top:0">Start from a saved form</label><div class="row"><select id="fbsel" class="grow"><option value="">Choose a form…</option>
    <optgroup label="Built in">${BUILT_IN_FORMS.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</optgroup>
    ${templates.length ? `<optgroup label="Saved forms">${templates.map(f => `<option value="s:${f.id}">${esc(f.name)}</option>`).join('')}</optgroup>` : ''}</select><button class="btn sm" data-fb="load">Load</button></div>
    <button class="btn sm" data-fb="save">Save this form as a template</button></div>
  <p class="sub">Always on the form: first and last name, email, the 13-or-older certification (for drivers 17 and under), the 18+ question that sets the fee, the class picker and the rules confirmation.</p>
  <h4>Class picker</h4>
  <label class="f">Entries per driver in each class</label><select data-p="${p('perClass')}" data-n="1">${[1, 2, 3, 4, 5, 6].map(n => `<option value="${n}" ${(Number(form.perClass) || 1) === n ? 'selected' : ''}>${n === 1 ? 'Once (a checkbox per class)' : `Up to ${n} entries (trucks) per class`}</option>`).join('')}</select>
  <label class="f"><input type="checkbox" data-p="${p('askYoung')}" ${form.askYoung ? 'checked' : ''}> Parents can bring youth drivers (12 and under) and enter them in classes. Only a number and, with the parent’s consent, a first name or nickname are collected.</label>
  ${form.askYoung ? `<label class="f">Most youth drivers per registration</label><input type="number" min="1" max="6" data-p="${p('maxYoung')}" value="${Number(form.maxYoung) || 5}">` : ''}
  <label class="f">Note above the classes <span class="muted">(optional)</span></label><input type="text" data-p="${p('classIntro')}" maxlength="300" value="${esc(form.classIntro || '')}">
  <h4>Volunteers and free entries</h4>
  <label class="f"><input type="checkbox" data-p="${p('judge')}" ${form.judge ? 'checked' : ''}> Ask if they’ll judge</label>
  ${form.judge ? `<input type="text" data-p="${p('judgeLabel')}" maxlength="200" value="${esc(form.judgeLabel || '')}">` : ''}
  <label class="f"><input type="checkbox" data-p="${p('setup')}" ${form.setup ? 'checked' : ''}> Ask if they’ll help with setup</label>
  ${form.setup ? `<input type="text" data-p="${p('setupLabel')}" maxlength="200" value="${esc(form.setupLabel || '')}">` : ''}
  <label class="f"><input type="checkbox" data-p="${p('freeAsk')}" ${form.freeAsk ? 'checked' : ''}> Add another yes/no question that can earn a free entry</label>
  ${form.freeAsk ? `<input type="text" data-p="${p('freeAskLabel')}" maxlength="200" placeholder="I’m donating a raffle prize" value="${esc(form.freeAskLabel || '')}">` : ''}
  <p class="sub">Yes answers show on Check-in so you can award the free entry.</p>
  <h4>Your questions</h4>
  ${(form.fields || []).map((f, i) => `<div class="fbq"><div class="row"><input type="text" class="grow" data-p="${p(`fields.${i}.label`)}" maxlength="200" value="${esc(f.label)}" placeholder="Question">
    <button class="btn sm" data-fb="up" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button class="btn sm" data-fb="down" data-i="${i}" ${i < form.fields.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button></div>
    <div class="row"><select data-p="${p(`fields.${i}.type`)}" data-fbre="1">${Object.entries(FIELD_TYPES).map(([k, v]) => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
    <label><input type="checkbox" data-p="${p(`fields.${i}.required`)}" ${f.required ? 'checked' : ''}> Required</label><button class="rm" data-fb="del" data-i="${i}">remove</button></div>
    ${withOptions(f.type) ? `<label class="f">Choices, one per line</label><textarea rows="3" data-lines="${p(`fields.${i}.options`)}">${esc((f.options || []).join('\n'))}</textarea>` : ''}
    <input type="text" data-p="${p(`fields.${i}.help`)}" maxlength="200" placeholder="Help text (optional)" value="${esc(f.help || '')}"></div>`).join('') || '<p class="muted">No extra questions.</p>'}
  <button class="btn sm" data-fb="add" ${(form.fields || []).length >= 25 ? 'disabled' : ''}>+ Add question</button>
  <p class="sub">Don’t ask for children’s names, ages or other details: anyone under 13 must not give personal information online. Press Save at the bottom, then preview it on the Register tab.</p></div>`;
}
