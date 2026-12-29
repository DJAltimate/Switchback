// Server-side Firestore access with a Google service account (GOOGLE_SA_KEY secret = the whole key .json).
// Used for jobs no single signed-in person could do: waitlist promotions and nightly backups.
import {fromFirestore} from './confirm.js';
const enc = new TextEncoder();
const b64u = b => btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let tok = {v: '', exp: 0};
export const hasSA = env => !!env.GOOGLE_SA_KEY;
export async function gToken(env) {
  if (tok.v && Date.now() < tok.exp - 120e3) return tok.v;
  const sa = JSON.parse(env.GOOGLE_SA_KEY), now = Math.floor(Date.now() / 1000);
  const unsigned = b64u(JSON.stringify({alg: 'RS256', typ: 'JWT'})) + '.' + b64u(JSON.stringify({iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600}));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['sign']);
  const jwt = unsigned + '.' + b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(unsigned)));
  const r = await fetch('https://oauth2.googleapis.com/token', {method: 'POST', headers: {'content-type': 'application/x-www-form-urlencoded'}, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + jwt});
  const j = await r.json(); if (!r.ok) throw new Error('Google sign-in for the service account failed: ' + (j.error_description || j.error || r.status));
  tok = {v: j.access_token, exp: Date.now() + j.expires_in * 1000}; return tok.v;
}
// A Firebase custom sign-in token for one user, signed with the service account's own key.
export async function customToken(env, uid, claims) {
  const sa = JSON.parse(env.GOOGLE_SA_KEY), now = Math.floor(Date.now() / 1000);
  const unsigned = b64u(JSON.stringify({alg: 'RS256', typ: 'JWT'})) + '.' + b64u(JSON.stringify({iss: sa.client_email, sub: sa.client_email,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit', iat: now, exp: now + 3600, uid, ...(claims ? {claims} : {})}));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['sign']);
  return unsigned + '.' + b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(unsigned)));
}
export const base = env => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
export function toFS(v) {
  if (v === null || v === undefined) return {nullValue: null};
  if (typeof v === 'boolean') return {booleanValue: v};
  if (typeof v === 'number') return Number.isInteger(v) ? {integerValue: String(v)} : {doubleValue: v};
  if (typeof v === 'string') return {stringValue: v};
  if (Array.isArray(v)) return {arrayValue: {values: v.map(toFS)}};
  return {mapValue: {fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toFS(x)]))}};
}
async function call(env, url, opt = {}) {
  const r = await fetch(url, {...opt, headers: {authorization: 'Bearer ' + await gToken(env), 'content-type': 'application/json', ...(opt.headers || {})}});
  if (!r.ok && r.status !== 404) throw new Error(`Firestore ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.status === 404 ? null : r.json();
}
export async function getDoc(env, path) { const d = await call(env, `${base(env)}/${path}`); return d ? {id: path.split('/').pop(), _updateTime: d.updateTime, ...fromFirestore(d)} : null; }
export async function listDocs(env, path) {
  const out = []; let page = '';
  do { const d = await call(env, `${base(env)}/${path}?pageSize=300${page ? '&pageToken=' + page : ''}`); (d?.documents || []).forEach(x => out.push({id: x.name.split('/').pop(), _updateTime: x.updateTime, ...fromFirestore(x)})); page = d?.nextPageToken || ''; } while (page);
  return out;
}
// Change some fields; with `updateTime` it only applies if nobody changed the document since it was read, with
// `exists: false` only if it isn't there yet. `mask` lists the exact paths to change (a.b inside a map) instead of whole fields.
export async function patchDoc(env, path, data, {updateTime, exists, remove = [], mask: paths} = {}) {
  const mask = [...(paths || Object.keys(data)), ...remove].map(f => 'updateMask.fieldPaths=' + encodeURIComponent(f.split('.').map(p => /^[a-zA-Z_][a-zA-Z_0-9]*$/.test(p) ? p : '`' + p + '`').join('.'))).join('&');
  const pre = updateTime ? '&currentDocument.updateTime=' + encodeURIComponent(updateTime)  : exists === false ? '&currentDocument.exists=false' : '';
  return call(env, `${base(env)}/${path}?${mask}${pre}`, {method: 'PATCH', body: JSON.stringify({fields: toFS(data).mapValue.fields})});
}
// Several changes that all happen or none do, each only if its document hasn't changed since it was read:
// [{path, set: fields, updateTime} | {path, del: true, updateTime}]; updateTime '' = the document must not exist yet.
// Returns false when something changed meanwhile (nothing is saved then).
export async function commitDocs(env, ops) {
  const root = base(env).split('/v1/')[1], writes = ops.map(o => ({
    ...(o.del ? {delete: `${root}/${o.path}`} : {update: {name: `${root}/${o.path}`, fields: toFS(o.set).mapValue.fields}, updateMask: {fieldPaths: Object.keys(o.set)}}),
    currentDocument: o.updateTime ? {updateTime: o.updateTime} : {exists: false}}));
  const r = await fetch(`${base(env)}:commit`, {method: 'POST', headers: {authorization: 'Bearer ' + await gToken(env), 'content-type': 'application/json'}, body: JSON.stringify({writes})});
  if (r.ok) return true;
  const t = await r.text(); if (/FAILED_PRECONDITION|ALREADY_EXISTS|NOT_FOUND|ABORTED/.test(t)) return false;
  throw new Error(`Firestore ${r.status}: ${t.slice(0, 200)}`);
}
// A competition's team records (members/{email}__{compId}), and its organizers' emails from them.
export async function teamMembers(env, compId) {
  if (!compId) return [];
  const q = {structuredQuery: {from: [{collectionId: 'members'}], where: {fieldFilter: {field: {fieldPath: 'compId'}, op: 'EQUAL', value: {stringValue: compId}}}, limit: 100}};
  const rows = await call(env, `${base(env)}:runQuery`, {method: 'POST', body: JSON.stringify(q)});
  return (rows || []).filter(r => r.document).map(r => fromFirestore(r.document)).filter(m => m.email);
}
export async function organizerEmails(env, compId, max = 20) {
  return (await teamMembers(env, compId)).filter(m => m.role === 'organizer').map(m => String(m.email).toLowerCase()).slice(0, max);
}
// Every document in the database whose path passes keep (one request per 500). The query names no collection, which
// Firestore reads as all of them.
export async function allDocs(env, budget, keep = () => true) {
  const out = []; let after = null;
  for (;;) {
    if (budget && budget.left-- <= 0) { budget.partial = true; break; }
    const q = {structuredQuery: {from: [{allDescendants: true}], orderBy: [{field: {fieldPath: '__name__'}}], limit: 500, ...(after ? {startAt: {values: [{referenceValue: after}], before: false}} : {})}};
    const rows = await call(env, `${base(env)}:runQuery`, {method: 'POST', body: JSON.stringify(q)});
    const docs = (rows || []).filter(r => r.document).map(r => r.document);
    docs.forEach(d => { const path = d.name.split('/documents/')[1]; if (keep(path)) out.push({path, updateTime: d.updateTime, fields: d.fields || {}}); });   // raw, so a restore is exact
    if (docs.length < 500) break; after = docs[docs.length - 1].name;
  }
  return out;
}
// The paths of everything under a document, however deep (names only, 500 a request).
export async function namesUnder(env, path) {
  const out = []; let after = null;
  for (;;) {
    const q = {structuredQuery: {select: {fields: [{fieldPath: '__name__'}]}, from: [{allDescendants: true}], orderBy: [{field: {fieldPath: '__name__'}}], limit: 500, ...(after ? {startAt: {values: [{referenceValue: after}], before: false}} : {})}};
    const docs = (await call(env, `${base(env)}/${path}:runQuery`, {method: 'POST', body: JSON.stringify(q)}) || []).filter(r => r.document).map(r => r.document.name);
    docs.forEach(n => { const p = n.split('/documents/')[1]; if (p.startsWith(path + '/')) out.push(p); });
    if (docs.length < 500) return out; after = docs[docs.length - 1];
  }
}
// Documents of a collection whose field equals a value (one request, up to `limit`).
export async function queryEq(env, collection, field, value, limit = 500) {
  const q = {structuredQuery: {from: [{collectionId: collection}], where: {fieldFilter: {field: {fieldPath: field}, op: 'EQUAL', value: toFS(value)}}, limit}};
  const rows = await call(env, `${base(env)}:runQuery`, {method: 'POST', body: JSON.stringify(q)});
  return (rows || []).filter(r => r.document).map(r => ({id: r.document.name.split('/').pop(), _updateTime: r.document.updateTime, ...fromFirestore(r.document)}));
}
// Several writes in one request, all or none: [{set: path, data}, {del: path}]. A set replaces the whole document.
// With updateTime, only if the document hasn't changed since it was read; '' on a set = it must not exist yet.
export async function commit(env, ops) {
  if (!ops.length) return null;
  const name = p => `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${p}`;
  const only = o => (o.updateTime ? {currentDocument: {updateTime: o.updateTime}} : o.updateTime === '' ? {currentDocument: {exists: false}} : {});
  const writes = ops.map(o => o.del ? {delete: name(o.del), ...only(o)} : o.patch ? {update: {name: name(o.patch), fields: toFS(o.data || {}).mapValue.fields}, updateMask: {fieldPaths: [...Object.keys(o.data || {}), ...(o.remove || [])]}, ...(o.updateTime ? {currentDocument: {updateTime: o.updateTime}} : {})} : {update: {name: name(o.set), fields: toFS(o.data).mapValue.fields}, ...only(o)});
  return call(env, `${base(env)}:commit`, {method: 'POST', body: JSON.stringify({writes})});
}
// Documents of one subcollection (of the document at parent) whose field is one of these values.
export async function queryIn(env, parent, collection, field, values, limit = 50) {
  const q = {structuredQuery: {from: [{collectionId: collection}], where: {fieldFilter: {field: {fieldPath: field}, op: 'IN', value: toFS(values)}}, limit}};
  const rows = await call(env, `${base(env)}/${parent}:runQuery`, {method: 'POST', body: JSON.stringify(q)});
  return (rows || []).filter(r => r.document).map(r => ({id: r.document.name.split('/').pop(), _updateTime: r.document.updateTime, ...fromFirestore(r.document)}));
}
