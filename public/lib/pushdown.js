// "Which upcoming events should get this change?" Pure logic, tested in Node.
//
// The competition keeps one copy of its general rules and classes; each event keeps its own copy, so an event never
// changes by itself. After an organizer saves the competition's copy, they pick the upcoming events to update.
// A change = {id, label, from, to, get(event), set(event)}:
//   from, to   the competition's text before and after ('from' undefined = unknown, so any difference is the event's own)
//   get        the event's current text, or undefined when the change doesn't apply to it (it doesn't run that class)
//   from and label can also be functions of the event, when each event may start from a different version (rulesets)
//   set        the event with the change made, as {field: value}; changes are applied one after another
import {compClassOf} from './classes.js';

export const sameText = (a, b) => { const n = s => String(s ?? '').replace(/\r\n?/g, '\n').trim(); return n(a) === n(b); };

// One row per event: {id, event, todo: [changes to make], edited: [those where the event has its own wording],
// locked, on: ticked to start with}. Events with scores are locked. An event with its own wording starts unticked.
export function pushRows(events, changes, locked = () => false) {
  return (events || []).map(event => {
    const todo = (changes || []).map(c => ({...c, from: typeof c.from === 'function' ? c.from(event) : c.from, label: typeof c.label === 'function' ? c.label(event) : c.label})).filter(c => { const v = c.get(event); return v !== undefined && !sameText(v, c.to); });
    const edited = todo.filter(c => c.from === undefined || !sameText(c.get(event), c.from)), lock = !!locked(event);
    return {id: event.id, event, todo, edited, locked: lock, on: !lock && todo.length > 0 && !edited.length};
  });
}

// What to save on an event: only the fields that change.
export function pushPatch(event, todo) {
  let e = event; const patch = {};
  (todo || []).forEach(c => { const p = c.set(e); Object.assign(patch, p); e = {...e, ...p}; });
  return patch;
}

export const generalRulesChange = (from, to) => ({id: 'generalRules', label: 'General rules', from, to, get: e => e.generalRules || '', set: () => ({generalRules: to})});

// Class names and class rules (fees, course and limits stay the event's own). before = the class list before the save,
// or null to compare events with the list as it is now.
export function classChanges(before, after) {
  const out = [], list = before || after || [];
  (after || []).forEach(cc => {
    const old = before ? before.find(x => x.id === cc.id) : null; if (before && !old) return;   // a new class: no event runs it yet
    const at = e => (e.classes || []).findIndex(k => (k.compClassId ? k.compClassId === cc.id : compClassOf(k, list)?.id === cc.id));
    const get = f => e => { const i = at(e); return i < 0 ? undefined : e.classes[i][f] || ''; };
    const set = f => e => { const i = at(e); return {classes: e.classes.map((k, j) => j === i ? {...k, [f]: cc[f] || '', compClassId: cc.id} : k)}; };
    [['name', 'Class name: ' + cc.name], ['rules', 'Rules for ' + cc.name]].forEach(([f, label]) => {
      if (old && sameText(old[f], cc[f])) return;
      out.push({id: `${f}:${cc.id}`, label: old && f === 'name' ? `${old.name} \u2192 ${cc.name}` : label, from: old ? old[f] || '' : undefined, to: cc[f] || '', get: get(f), set: set(f)});
    });
  });
  // Rules before names: an event class with no link yet is found by its old name.
  return out.sort((a, b) => (a.id.startsWith('name:') ? 1 : 0) - (b.id.startsWith('name:') ? 1 : 0));
}
