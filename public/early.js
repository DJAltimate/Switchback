// Returning drivers' early registration. An event in automatic mode can open early for drivers who have been to the
// competition before: returning/{compId}~{email} says who (made by the server from check-in records, or added by an
// organizer for drivers from before the app). regFor(c) is regState for the signed-in person.
import {regState} from './lib/regwindow.js';
let G = {};
const RET = {};   // compId~email -> true | false | 'loading' (looked up once per visit; signing in again looks again)
export function initEarly(g) { G = g; }   // {db, user, redraw}
export const returningId = (compId, email) => `${compId}~${String(email || '').toLowerCase()}`;
export function isReturning(compId) {
  const u = G.user?.(); if (!compId || !u?.email) return false;
  const k = returningId(compId, u.email);
  if (!(k in RET)) { RET[k] = 'loading'; G.db().get('returning/' + k).then(d => { RET[k] = !!d; if (d) G.redraw?.(); }, () => { RET[k] = false; }); }
  return RET[k] === true;
}
export const regFor = (c, now) => regState(c, now, {returning: !!c?.regEarlyFrom && isReturning(c.compId)});
export const forgetReturning = () => { Object.keys(RET).forEach(k => delete RET[k]); };
