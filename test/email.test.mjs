import {buildEmail} from '../functions/api/confirm.js';
import assert from 'node:assert/strict';
const html = buildEmail({name:'Rumble <b>', location:'Shop', dates:[{date:'2026-12-05',label:'Day'}], generalRules:'Be kind', classes:[{id:'a',name:'Box Stock',feeAdult:10,rules:'Stock only'},{id:'b',name:'Modified',feeAdult:10,rules:'Mods ok'}]},
 {name:'Pat Lee', counts:{a:1}, setup:true, judge:'no'});
assert(html.includes('Stock only') && !html.includes('Mods ok'), 'only chosen class rules');
assert(html.includes('Setup volunteer') && !html.includes('Judge volunteer'));
assert(!html.includes('<b>') || html.includes('&lt;b&gt;'), 'escaped');
console.log('email tests passed');
