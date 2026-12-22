// Registering for several dates at once (the new form's "Which dates?" box). Pure logic, tested in Node.
// Each date still gets its own ordinary entry; a date whose registration hasn't opened yet gets a request instead,
// which becomes an entry when it opens. Only dates of the same competition and season that use the new form and ask
// the same questions are offered, so one set of answers fits all of them.

// The questions an event asks, as text, so two events can be compared. Fees and classes are not part of it.
export const formKey = F => JSON.stringify(F || {});

// The other dates someone could add while registering for cur. contests = every event; opts:
//  seasonOf(c), seriesOf(c) = the event's season and series ids; state(c) = regState(c); quick(c) = uses the new form;
//  form(c) = its form. Returns [{c, group: 'series' | 'season', kind: 'open' | 'request' | 'own', why}], by date.
//  'own' = it asks other questions, so it is registered on its own page.
export function dateChoices(cur, contests, {seasonOf, seriesOf, state, quick, form, startOf}) {
  if (!cur?.compId) return [];
  const season = seasonOf(cur), series = seriesOf(cur), key = formKey(form(cur));
  if (!season) return [];
  return (contests || []).filter(c => c.id !== cur.id && c.compId === cur.compId && c.published && seasonOf(c) === season)
    .map(c => {
      const s = state(c), group = series && seriesOf(c) === series ? 'series' : 'season';
      const kind = s.open ? 'open' : s.why === 'before' && s.from ? 'request' : '';
      if (!kind) return null;
      return {c, group, kind: !quick(c) || formKey(form(c)) !== key ? 'own' : kind, from: s.from || 0};
    }).filter(Boolean).sort((a, b) => String(startOf(a.c)).localeCompare(String(startOf(b.c))));
}

// The class an event runs for another event's class: the same competition class, else the same name.
export function classIn(k, to) {
  const l = to?.classes || [], name = x => String(x?.name || '').trim().toLowerCase();
  return (k.compClassId && l.find(x => x.compClassId === k.compClassId)) || l.find(x => name(x) === name(k)) || null;
}

// The form's class choices (keyed by from's class ids) moved to event to's class ids. missing = class names to doesn't run.
export function mapChoices(from, to, r) {
  const out = {self: {}, kidCounts: {}, carsFor: {}, numFor: {}, cars: {}, missing: []};
  for (const k of from?.classes || []) {
    const any = Number(r.self?.[k.id]) || (r.kidCounts?.[k.id] || []).some(n => Number(n));
    if (!any) continue;
    const t = classIn(k, to); if (!t) { out.missing.push(k.name); continue; }
    if (Number(r.self?.[k.id])) out.self[t.id] = Number(r.self[k.id]);
    if (r.kidCounts?.[k.id]) out.kidCounts[t.id] = [...r.kidCounts[k.id]];
    if (r.carsFor?.[k.id]) out.carsFor[t.id] = {...r.carsFor[k.id]};
    else if (r.cars?.[k.id]) out.carsFor[t.id] = {s0: r.cars[k.id]};
    if (r.numFor?.[k.id]) out.numFor[t.id] = {...r.numFor[k.id]};
  }
  return out;
}

// Which dates start ticked: every series date when "whole series" is on; dates of the season outside the series never.
export function startPicked(choices, whole) {
  return new Set(whole ? choices.filter(x => x.group === 'series' && x.kind !== 'own').map(x => x.c.id) : []);
}

// The id of a "whole series" sign-up.
export const subId = (compId, seriesId, uid) => `${compId}~${seriesId}~${uid}`;
