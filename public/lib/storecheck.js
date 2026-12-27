// Does this browser's saved storage (IndexedDB) still answer? Safari can leave a database hanging: it neither opens nor fails.
// Firebase waits for it without a limit, so the page would stay on its grey boxes for good.
// True = it opens and reads (or doesn't exist yet). False = it failed, or gave no answer in time.
export function answers(name, ms = 6000) {
  return new Promise(done => {
    let db = null, over = false;
    const end = ok => { if (over) return; over = true; clearTimeout(t); try { db?.close(); } catch (e) {} done(ok); };
    const t = setTimeout(end, ms, false);
    try {
      const r = indexedDB.open(name); let fresh = false;
      // Not there yet: leave it that way, so Firebase makes it itself.
      r.onupgradeneeded = () => { fresh = true; r.transaction.abort(); };
      r.onerror = e => { e.preventDefault?.(); end(fresh); };
      r.onsuccess = () => {
        db = r.result; if (over) return db.close();
        // It can also open and then never read, so read one key.
        try {
          const s = db.objectStoreNames[0]; if (!s) return end(true);
          const q = db.transaction(s).objectStore(s).getAllKeys(null, 1); q.onsuccess = () => end(true); q.onerror = () => end(false);
        } catch (e) { end(false); }
      };
    } catch (e) { end(false); }
  });
}
// Firebase looks for window.indexedDB before using it: without it, sign-in is kept in localStorage instead.
export function hideStorage() { try { Object.defineProperty(window, 'indexedDB', {value: undefined, configurable: true}); } catch (e) {} }
