// A registration's entries: one per class and driver, with its run (if made), fee and whether it is one of the free ones.
// Pure, so the app and the Worker agree on which runs are free.
import {applyFree} from './queue.js';
import {slotLabel} from './youth.js';
import {matchClass} from './runmatch.js';
export function slotList(e, classes, runs) {
  const out = [], own = runs.filter(r => r.id.startsWith(e.id + '_'));
  (classes || []).forEach(k => { for (const m of matchClass(e, k.id, own).slots) {
    const {id, i, kid} = m, run = m.run || {}, young = run.young ?? (kid !== null || !e.adult);
    out.push({id, run, k, i, young, kid, label: slotLabel(e, k.id, i), fee: young ? k.feeYoung : k.feeAdult, uid: e.id});
  } });
  applyFree(out, e.free || 0); return out;
}
