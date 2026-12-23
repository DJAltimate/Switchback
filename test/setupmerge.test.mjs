// Two organizers with Setup open: saving one screen keeps what the other changed.
import assert from 'node:assert/strict';
import {setupBase, mergeSetup} from '../public/lib/setupmerge.js';
const saved = {id: 'e', name: 'Feb', location: 'Hall', classes: [{id: 'a'}], old: 1}, form = {...saved, scoreButtons: []}, base = setupBase(saved, form);
assert.deepEqual(mergeSetup({...form, name: 'Feb Rumble'}, base, saved), {...form, name: 'Feb Rumble'}, 'nobody else changed anything');
let r = mergeSetup({...form, name: 'Feb Rumble'}, base, {id: 'e', name: 'Feb', location: 'Barn', classes: [{id: 'a'}, {id: 'b'}], returningAt: 5});
assert.deepEqual(r, {id: 'e', name: 'Feb Rumble', location: 'Barn', classes: [{id: 'a'}, {id: 'b'}], returningAt: 5, scoreButtons: []}, 'the other person\u2019s place and class stay, and the server\u2019s own field');
r = mergeSetup({...form, location: 'Mine'}, base, {...saved, location: 'Theirs'}); assert.equal(r.location, 'Mine', 'both changed it: this save wins');
assert.deepEqual(mergeSetup(form, null, saved), form);
console.log('setupmerge ok');
