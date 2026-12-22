// After a registration changes: puts its runs in step (a dropped entry leaves the line, a run keeps its own driver) and
// tells the check-in staff's phones when it happens during the contest. The Worker does it (src/regchange.js), because a
// driver's phone may not write runs. In demo mode there is no Worker, so the same steps run here, without the alert.
import {DEMO} from './lib/store.js';
import {syncRuns} from './lib/runmatch.js';
export async function syncReg({db}, cid, uid, wait = 0) {
  if (wait) await new Promise(r => setTimeout(r, wait));
  try {
    if (!DEMO) return void await fetch('/api/reg-changed', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid, uid, idToken: await db.idToken()})});
    const [c, e, runs] = await Promise.all([db.get('contests/' + cid), db.get(`contests/${cid}/entries/${uid}`), db.list(`contests/${cid}/runs`)]); if (!c || !e) return;
    const p = syncRuns(e, c.classes || [], runs), at = id => `contests/${cid}/runs/${id}`;
    const ops = [...p.del.map(id => ({path: at(id), del: true})), ...Object.entries(p.set).map(([id, update]) => ({path: at(id), update}))];
    if (ops.length) await db.batch(ops);
  } catch (e) {}   // an organizer's screen leaves dropped runs off the schedule by itself (app.js shownRuns)
}
