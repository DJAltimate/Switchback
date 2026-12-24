import assert from 'node:assert/strict';
import {pageTitle} from '../public/lib/pagetitle.js';
for (const [h, o, want] of [['', {}, 'Switchback'], ['#/', {}, 'Switchback'], ['#/c/x/checkin', {event: 'Jan'}, 'Check-in \u00b7 Jan \u00b7 Switchback'], ['#/c/x', {event: 'Jan'}, 'Jan \u00b7 Switchback'],
  ['#/c/x/setup', {event: 'Jan', tab: 'info'}, 'Jan \u00b7 Switchback'], ['#/c/x/run', {}, 'Run control \u00b7 Switchback'], ['#/k/m/sponsors', {comp: 'MRR'}, 'Sponsors \u00b7 MRR \u00b7 Switchback'],
  ['#/k/m', {comp: 'MRR'}, 'MRR \u00b7 Switchback'], ['#/me', {}, 'My garage \u00b7 Switchback'], ['#/me/goals', {}, 'Goals \u00b7 Switchback'], ['#/nope', {}, 'Switchback']]) assert.equal(pageTitle(h, o), want);
console.log('pagetitle ok');
