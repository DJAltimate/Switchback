import {firebaseConfig} from '../config.js';
import {answers, hideStorage} from './storecheck.js';
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
// Like Firestore's merge: nested maps merge key by key; arrays and other values replace.
const isMap = v => v && typeof v === 'object' && !Array.isArray(v);
function deepMerge(a, b) { const o = {...a}; for (const [k, v] of Object.entries(b)) o[k] = isMap(v) && isMap(a[k]) ? deepMerge(a[k], v) : v; return o; }
export const DEMO = !firebaseConfig.apiKey;
let impl;
export async function init() { impl = DEMO ? demo() : await firebase(); return impl; }
export const S = () => impl;

// ---------- Firebase ----------
export function roomToSave() { try { localStorage.setItem('sb_room', 'x'.repeat(4000)); localStorage.removeItem('sb_room'); return true; } catch (e) { return false; } }
// In Safari and on phones, Firebase loads its Google sign-in window before it says who is signed in, and waits up to a minute for it.
// Give it 4 s at the start, then open the app; it keeps loading for when someone taps Sign in with Google.
function quickStart(Resolver) {
  let first = true;
  return class extends Resolver {
    _initialize(auth) {
      const p = super._initialize(auth); if (!first) return p;
      first = false; return Promise.race([p, new Promise((_, no) => setTimeout(no, 4000, new Error('slow')))]);
    }
  };
}
async function firebase() {
  const [{initializeApp}, A, F, signInOk, beatOk, dataOk] = await Promise.all([
    import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js'),
    answers('firebaseLocalStorageDb'), answers('firebase-heartbeat-database'), answers(`firestore/[DEFAULT]/${firebaseConfig.projectId}/main`)]);
  // Storage that doesn't answer: open without it. A stuck sign-in store means signing in again; a stuck data store only means no saved copy.
  const signInStuck = !signInOk || !beatOk, stuck = signInStuck || !dataOk;
  if (signInStuck) hideStorage();
  const app = initializeApp(firebaseConfig), auth = A.initializeAuth(app, {
    persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence, A.browserSessionPersistence], popupRedirectResolver: quickStart(A.browserPopupRedirectResolver)});
  // Keep a copy of the data on the device so judges and check-in keep working with no signal; writes sync when back online.
  // That needs room on the phone. With storage full or blocked, Firestore stops for good at its first write (a blank page), so
  // keep the data in memory instead: everything works, but changes made with no signal are lost if the page is closed.
  let db; try { db = F.initializeFirestore(app, {localCache: !stuck && roomToSave() ? F.persistentLocalCache({tabManager: F.persistentMultipleTabManager()}) : F.memoryLocalCache()}); } catch (e) { db = F.getFirestore(app); }
  // Storage that fills up while the app is open stops Firestore the same way; a reload gets past it.
  const dead = x => { if (x?.name === 'QuotaExceededError' || /FIRESTORE.*INTERNAL ASSERTION FAILED/.test(String(x?.message || x || ''))) dispatchEvent(new CustomEvent('sb-store-dead')); };
  addEventListener('error', e => dead(e.error || e.message)); addEventListener('unhandledrejection', e => dead(e.reason));
  // Firestore applies a write on this device at once but only resolves it when the server confirms, which never
  // happens with no signal. Resolve after a short wait so the screen never hangs; report real failures separately.
  // Counts writes the server hasn't confirmed yet, so screens can show "Saving..." vs "Synced".
  let pending = 0; const ping = () => dispatchEvent(new CustomEvent('sb-sync', {detail: pending}));
  const wlog = (p, phase, e) => dispatchEvent(new CustomEvent('sb-write', {detail: {p, phase, err: e?.code || e?.message}}));
  const track = (pr, p = '') => { pending++; ping(); wlog(p, 'sent'); pr.then(() => wlog(p, 'saved'), e => { wlog(p, 'failed', e); dispatchEvent(new CustomEvent('sb-write-error', {detail: e})); }).finally(() => { pending--; ping(); }); return pr; };
  const soft = (pr, p) => Promise.race([track(pr, p), new Promise(r => setTimeout(r, 1500))]);
  const ref = p => { const s = p.split('/'); return s.length % 2 ? F.collection(db, p) : F.doc(db, p); };
  const listen = (p, cb, refused = () => {}) => {
    const r = ref(p);
    return F.onSnapshot(r, s => cb(r.type === 'collection' || s.docs ? s.docs.map(d => ({id: d.id, ...d.data()})) : (s.exists() ? {id: s.id, ...s.data()} : null)), e => { console.warn(p, e.code); if (e.code === 'permission-denied') refused(); });
  };
  return {
    demo: false, stuck: stuck && {signIn: signInStuck},
    async onAuth(cb) {
      if (A.isSignInWithEmailLink(auth, location.href)) {
        let email = localStorage.getItem('rcc_email') || await (await import('./ask.js')).ask({title: 'Finish signing in', message: 'Confirm the email you asked for the sign-in link with:', placeholder: 'name@example.com', ok: 'Sign in'});
        try { await A.signInWithEmailLink(auth, email, location.href); history.replaceState(null, '', location.pathname + location.hash); } catch (e) { alert('Sign-in link problem: ' + e.message); }
      }
      A.onAuthStateChanged(auth, async u => {
        if (!u) return cb(null);
        // The app opens with the answer saved on this device, or after 4 s without one, and corrects itself if the server disagrees.
        const ref = F.doc(db, 'admins', u.uid), tell = admin => cb({uid: u.uid, email: u.email, verified: u.emailVerified, name: u.displayName || '', admin});
        const asked = F.getDoc(ref).then(s => s.exists()), known = F.getDocFromCache(ref).then(s => s.exists());
        const first = await Promise.race([known.catch(() => asked).catch(() => false), new Promise(r => setTimeout(r, 4000, false))]); tell(first);
        asked.then(a => { if (a !== first && auth.currentUser?.uid === u.uid) tell(a); }, () => {});
      });
    },
    signInGoogle: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()),
    // Our own email (better delivery than Firebase's) when the server can send it; otherwise Firebase sends it.
    async emailLink(email) {
      try { localStorage.setItem('rcc_email', email); } catch (e) {}   // full: the link asks for the email again
      const url = location.origin + location.pathname;
      try {
        const r = await fetch('/api/signin-link', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({email, continueUrl: url})});
        const j = await r.json().catch(() => ({}));
        if (j.sent) return 'ours';
        if (j.error) throw new Error(j.error);
      } catch (e) { if (!/fetch|network|load/i.test(e.message)) throw e; }
      await A.sendSignInLinkToEmail(auth, email, {url, handleCodeInApp: true});
      return 'firebase';
    },
    // The 6-digit code from the sign-in email (for the home-screen app, where email links open in Safari instead).
    async signInWithCode(email, code) {
      const r = await fetch('/api/signin-code', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({email, code})});
      const j = await r.json().catch(() => ({}));
      if (!j.token) throw new Error(j.error || 'That code didn\u2019t work. Try again.');
      await A.signInWithCustomToken(auth, j.token);
    },
    signOut: () => A.signOut(auth),
    idToken: () => auth.currentUser.getIdToken(),
    watch(p, cb) { return listen(p, cb); },
    // A feed the server refuses until something this phone is still saving arrives (a judge's PIN). A refused feed never comes
    // back by itself, so ask again: after 1, 2, 3, 4, then every 5 seconds, for about two minutes.
    watchRetry(p, cb) {
      let off = null, t = null, n = 0, ended = false;
      const go = () => { off = listen(p, cb, () => { if (!ended && n < 26) t = setTimeout(go, Math.min(1000 * ++n, 5000)); }); };
      go(); return () => { ended = true; clearTimeout(t); off?.(); };
    },
    // A collection filtered on one field, for collections people may only read their own documents of.
    watchWhere(p, field, value, cb) {
      return F.onSnapshot(F.query(F.collection(db, p), F.where(field, '==', value)), s => cb(s.docs.map(d => ({id: d.id, ...d.data()}))), e => console.warn(p, e.code));
    },
    async get(p) { const s = await F.getDoc(F.doc(db, p)); return s.exists() ? {id: s.id, ...s.data()} : null; },
    // Only what this device has saved, without asking the server: a document (null = not saved here) or a collection.
    async peek(p) { try { const s = await F.getDocFromCache(F.doc(db, p)); return s.exists() ? {id: s.id, ...s.data()} : null; } catch (e) { return null; } },
    async peekList(p) { const s = await F.getDocsFromCache(F.collection(db, p)); return s.docs.map(d => ({id: d.id, ...d.data()})); },
    // Start a new connection, for when the phone holds on to one that no longer answers. Unsaved changes are kept and sent.
    reconnect: () => F.disableNetwork(db).then(() => F.enableNetwork(db)),
    pending: () => pending,
    // Straight from the server, skipping the live feed (which iPhones can leave stalled after the screen locks).
    async fresh(p) { const d = await F.getDocFromServer(F.doc(db, p)); return d.exists() ? {id: d.id, ...d.data()} : null; },
    // Read-check-write on the server: fn(docs) returns a patch for the first path, or a string saying why not. It can also
    // return a list of writes that all happen or none do: [{path, update: whole fields}, {path, del: true}].
    // Two devices can't both win, so only one judge can start a run.
    async guarded(paths, fn) {
      wlog(paths[0], 'sent');
      try {
        // This phone's own saves go first (4 s at most). A run voided and started again at once was still "running" on the server,
        // so the start was refused and the driver stayed at the line.
        if (pending) await Promise.race([F.waitForPendingWrites(db), new Promise(r => setTimeout(r, 4000))]);
        const r = await F.runTransaction(db, async tx => {
          const docs = []; for (const p of paths) { const d = await tx.get(F.doc(db, p)); docs.push(d.exists() ? {id: d.id, ...d.data()} : null); }
          const patch = fn(docs); if (typeof patch === 'string' || !patch) return patch || 'refused';
          if (Array.isArray(patch)) patch.forEach(o => { const r = F.doc(db, o.path); if (o.del) tx.delete(r); else tx.update(r, o.update); });
          else tx.set(F.doc(db, paths[0]), patch, {merge: true});
          return true;
        });
        wlog(paths[0], r === true ? 'saved' : 'refused: ' + r); return r;
      } catch (e) { wlog(paths[0], 'failed', e); throw e; }
    },
    // Server time minus this device's clock, so every phone times runs from the same clock.
    // The server stamps the time while it handles the write, so it lies between t0 and t1 (the write's round trip).
    // Several tries; the quickest one wins, because a slow round trip (often the first, while connecting) can be off by seconds.
    async clockOffset(uid) {
      const ref = F.doc(db, 'clocks/' + uid); let best = null;
      for (let i = 0; i < 4; i++) {
        const t0 = Date.now(); await F.setDoc(ref, {t: F.serverTimestamp()}); const t1 = Date.now();
        const srv = (await F.getDocFromServer(ref)).data()?.t?.toMillis?.(); if (!srv) continue;
        const s = {o: Math.round(srv - (t0 + t1) / 2), rtt: t1 - t0}; if (!best || s.rtt < best.rtt) best = s;
        if (best.rtt < 250) break;
      }
      return best || {o: 0, rtt: null};
    },
    async list(p) { const s = await F.getDocs(F.collection(db, p)); return s.docs.map(d => ({id: d.id, ...d.data()})); },
    // A collection straight from the server, for when the normal read has stalled (Safari can leave the connection hanging).
    async listFresh(p) { const s = await F.getDocsFromServer(F.collection(db, p)); return s.docs.map(d => ({id: d.id, ...d.data()})); },
    // Only the documents whose field equals value (one small read instead of the whole collection); fresh = straight from the server.
    async listWhere(p, field, value, fresh = false) { const q = F.query(F.collection(db, p), F.where(field, '==', value)); const s = await (fresh ? F.getDocsFromServer(q) : F.getDocs(q)); return s.docs.map(d => ({id: d.id, ...d.data()})); },
    // Save one judge PIN try (rules: 5 tries, then a 15-minute wait). Returns 0 when saved, else about how many minutes to wait.
    async pinTry(p, guess) {
      return F.runTransaction(db, async tx => {
        const s = await tx.get(F.doc(db, p)), d = s.exists() ? s.data() : null, at = d?.at?.toMillis?.() || 0, left = at + 15 * 60e3 - Date.now();
        const n = !d || left < -5e3 ? 1 : (d.n || 0) + 1;
        if (n > 5) return Math.max(1, Math.ceil(left / 60e3));
        tx.set(F.doc(db, p), {n, guess, at: F.serverTimestamp()}); return 0;
      });
    },
    set: (p, d, merge = true) => soft(F.setDoc(F.doc(db, p), d, {merge}), p),
    del: p => soft(F.deleteDoc(F.doc(db, p)), p),
    // Waits for the server's answer (no 1.5 s shortcut) and throws if it refuses: for deletes that must be confirmed.
    // Several writes that all happen or none do: [{path, update: whole fields}, {path, set: whole document}, {path, fields: whole fields, making the document if needed}, {path, del: true}].
    // Like set, it doesn't hang without a signal; wait = true waits for the server's answer and throws without one;
    // wait = 'patient' waits for as long as it takes (registering: nobody is told they're in before they are).
    async batch(ops, wait = false) {
      const b = F.writeBatch(db); ops.forEach(o => { const r = F.doc(db, o.path); if (o.del) b.delete(r); else if (o.set) b.set(r, o.set); else if (o.fields) b.set(r, o.fields, {mergeFields: Object.keys(o.fields)}); else b.update(r, o.update); });
      if (!wait) return soft(b.commit(), ops[0].path);
      if (wait === 'patient') return track(b.commit(), ops[0].path);
      if (wait === 'quiet') return Promise.race([b.commit().catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
      wlog(ops[0].path, 'sent');
      try { await Promise.race([b.commit(), new Promise((_, rej) => setTimeout(() => rej(new Error('no answer yet. It saves by itself when the connection is back, so check before trying again')), 15000))]); wlog(ops[0].path, 'saved'); } catch (e) { wlog(ops[0].path, 'failed', e); throw e; }
    },
    delNow: p => Promise.race([F.deleteDoc(F.doc(db, p)), new Promise((_, rej) => setTimeout(() => rej(new Error('no answer from the server')), 15000))]),
    // For writes another device may already have made (two judges finalizing the same run): failures are expected, so stay quiet.
    setQuiet: (p, d, merge = true) => Promise.race([F.setDoc(F.doc(db, p), d, {merge}).catch(() => {}), new Promise(r => setTimeout(r, 1500))]),
    async add(p, d) { const r = await F.addDoc(F.collection(db, p), d); return r.id; }
  };
}

// ---------- Demo (browser only) ----------
function demo() {
  const KEY = 'rcc_demo';
  let data = {}; try { data = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  const subs = new Set(); let user = null, authCb = null;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} subs.forEach(f => f()); };
  const kids = p => Object.keys(data).filter(k => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(k => ({id: k.slice(p.length + 1), ...data[k]}));
  const isCol = p => p.split('/').length % 2 === 1;
  const api = {
    demo: true, _seeded: !!data.__seeded,
    onAuth(cb) { authCb = cb; cb(user); },
    async signInGoogle() { const admin = confirm('DEMO sign-in.\nOK = sign in as ADMIN\nCancel = sign in as a regular contestant'); user = {uid: admin ? 'demo-admin' : 'demo-user', email: admin ? 'admin@example.com' : 'racer@example.com', verified: true, name: admin ? 'Demo Admin' : 'Demo Racer', admin}; authCb(user); },
    async emailLink() { alert('Demo mode: no email is sent. Use the Google button to sign in.'); return 'ours'; },
    async signInWithCode() { throw new Error('Demo mode: codes aren\u2019t sent. Use the Google button to sign in.'); },
    async signOut() { user = null; authCb(null); },
    async idToken() { return 'demo'; },
    pending: () => 0, async clockOffset() { return {o: 0, rtt: 0}; },
    async list(p) { return Object.keys(data).filter(k => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(k => ({id: k.split('/').pop(), ...data[k]})); },
    watchRetry(p, cb) { return this.watch(p, cb); },
    watchWhere(p, field, value, cb) { return this.watch(p, l => cb(l.filter(x => x[field] === value))); },
    watch(p, cb) { const f = () => cb(isCol(p) ? kids(p) : (data[p] ? {id: p.split('/').pop(), ...data[p]} : null)); subs.add(f); f(); return () => subs.delete(f); },
    async get(p) { return data[p] ? {id: p.split('/').pop(), ...data[p]} : null; },
    async listFresh(p) { return api.list(p); },
    async listWhere(p, field, value) { return (await api.list(p)).filter(x => field.split('.').reduce((o, k) => o?.[k], x) === value); },
    async peek() { return null; }, async peekList() { return []; }, async reconnect() {},
    async fresh(p) { return data[p] ? {id: p.split('/').pop(), ...data[p]} : null; },
    async guarded(paths, fn) { const r = fn(paths.map(p => data[p] ? {id: p.split('/').pop(), ...data[p]} : null)); if (typeof r === 'string' || !r) return r || 'refused'; if (Array.isArray(r)) { await api.batch(r); return true; } data[paths[0]] = {...(data[paths[0]] || {}), ...r}; save(); return true; },
    async set(p, d, merge = true) { data[p] = merge ? deepMerge(data[p] || {}, d) : d; save(); },
    async del(p) { delete data[p]; save(); },
    async pinTry() { return 0; },
    async delNow(p) { delete data[p]; save(); },
    async batch(ops) { ops.forEach(o => { if (o.del) delete data[o.path]; else data[o.path] = o.set ? o.set : {...(data[o.path] || {}), ...(o.fields || o.update)}; }); save(); },
    async setQuiet(p, d, merge = true) { data[p] = merge ? deepMerge(data[p] || {}, d) : d; save(); },
    async add(p, d) { const id = 'd' + Math.random().toString(36).slice(2, 9); data[p + '/' + id] = d; save(); return id; },
    seedOnce(fn) { if (data.__seeded) return; data.__seeded = true; fn(api); }
  };
  window.addEventListener('storage', e => { if (e.key === KEY) { try { data = JSON.parse(e.newValue || '{}'); } catch (x) {} subs.forEach(f => f()); } });
  return api;
}
