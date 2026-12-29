// Phone alerts (Web Push): the sign-up card, turning alerts on and off, and the test alert.
// Moved out of app.js unchanged; app.js passes in what it owns (the database, the signed-in person, live contest data).
import {DEMO} from './lib/store.js';
import {blog} from './bugs.js';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let G = {db: () => null, ST: () => ({}), user: () => null, toast: () => {}};
export function initPush(g) { G = {...G, ...g}; }
// ---- phone alerts (Web Push) ----
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushOK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
// Are alerts on for this event? A phone has one alert address, but it is saved per event (contests/{cid}/push/{uid}), so an
// address from an earlier event doesn't count until it's saved for this one too. on: this phone gets this event's alerts.
// elsewhere: this is an iPhone browser, and the same person's home-screen app already gets them.
const KNOWN = new Map(), listeners = []; const onAlerts = f => listeners.push(f), told = () => listeners.forEach(f => f());
function alertState(cid) {
  const u = G.user(), key = `${u?.uid}|${cid}`; if (!u || !cid) return Promise.resolve(null);
  if (!KNOWN.has(key)) {
    const p = (async () => {
      let at = ''; const tab = isIOS && !standalone();
      if (pushOK() && Notification.permission === 'granted') at = (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())?.endpoint || '';
      if (!at && !tab) return {on: false, elsewhere: false};
      const l = Object.values((await G.db().get(`contests/${cid}/push/${u.uid}`))?.subs || {}).map(s => s?.endpoint).filter(Boolean);
      return {on: !!at && l.includes(at), elsewhere: tab && l.some(x => /^https:\/\/[^/]*apple\.com\//.test(x))};
    })();
    KNOWN.set(key, p); p.catch(() => { if (KNOWN.get(key) === p) KNOWN.delete(key); });   // no signal: look again next time
  }
  return KNOWN.get(key);
}
// Back from another app: alerts may have been turned on there, or notifications allowed in the phone's settings.
document.addEventListener('visibilitychange', () => { if (!document.hidden) { KNOWN.clear(); told(); } });
function pushCard() {
  let inner; const desk = G.ST().tab === 'checkin';
  // The check-in desk only sees the offer: nothing once alerts are on, or on a computer that can't show them.
  if (desk && (G.ST().pushOn || (!pushOK() && !isIOS))) return '<div id="pushcard"></div>';
  if (!G.user()) inner = 'Sign in to get a phone alert when your run moves or you’re up.';
  else if (!pushOK() && isIOS && !standalone()) inner = '<b>Get alerts on iPhone:</b> in Safari, tap <b>\u2022\u2022\u2022</b> then <b>Share</b> (or just the Share button), then <b>Add to Home Screen</b>. Open Switchback from your home screen, come back to this tab and tap <b>Turn on phone alerts</b>.';
  else if (!pushOK()) inner = 'This browser can’t show phone alerts. Keep this page open and it will chime instead.';
  else if (Notification.permission === 'denied') inner = 'Alerts are blocked for this site. Allow notifications for it in your phone’s settings, then come back here.';
  else if (G.ST().pushOn) inner = '✓ Phone alerts are on for this device. <button class="btn sm" data-a="pushtest">Send me a test alert</button> <button class="btn sm" data-a="pushoff">Turn off</button><div id="pushres" class="sub" role="status"></div>';
  else if (desk) inner = 'Get a phone alert when a checked-in driver changes their registration during the contest. <button class="btn pri sm" data-a="pushon">Turn on phone alerts</button>';
  else inner = 'Get a phone alert when your run order changes, when you’re 2 runs away, and when you’re up. <button class="btn pri sm" data-a="pushon">Turn on phone alerts</button>';
  return `<div class="card pushcard" id="pushcard">${inner}</div>`;
}
async function pushState() {
  if (!pushOK() || !G.user()) return;
  try { const st = G.ST(), on = !!(await alertState(st.cid))?.on; if (G.ST() !== st) return;   // they've opened another event meanwhile
    if (on !== !!G.ST().pushOn) { G.ST().pushOn = on; const el = $('#pushcard'); if (el) el.outerHTML = pushCard(); }
    // Organizers' alert addresses carry their email, so sponsor updates can reach them.
    if (on && G.ST().staffOn && G.user().email && !G.ST().pushMailed) { G.ST().pushMailed = true; G.db().set(`contests/${G.ST().cid}/push/${G.user().uid}`, {email: G.user().email}, true).catch(() => {}); } } catch (e) {}
}
const b64u = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(b, ch => ch.charCodeAt(0)); };
const hashOf = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
async function pushOn(cid = G.ST().cid) {
  const here = cid === G.ST().cid;
  try {
    const perm = await Notification.requestPermission();   // first, while the tap still counts as a tap (Safari)
    if (perm !== 'granted') return G.toast('Alerts weren’t allowed. You can allow them later in your phone’s settings.');
    const key = DEMO ? '' : (await (await fetch('/api/push/key')).json()).key;
    if (!key) return G.toast('Phone alerts aren’t set up for this site yet. Ask the organizer.');
    const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64u(key)}), j = sub.toJSON();
    await G.db().set(`contests/${cid}/push/${G.user().uid}`, {subs: {[await hashOf(j.endpoint)]: {endpoint: j.endpoint, keys: j.keys, ts: Date.now()}}, ...(here && G.ST().staffOn && G.user().email ? {email: G.user().email} : {})}, true);
    KNOWN.clear(); if (here) G.ST().pushOn = true; G.toast(G.ST().tab === 'checkin' ? 'Phone alerts are on for this event.' : 'Phone alerts are on. You’ll get one when your run moves or you’re up.');
  } catch (e) { G.toast('Couldn’t turn on alerts: ' + (e.message || e)); }
  finally { told(); }
  const el = $('#pushcard'); if (el) el.outerHTML = pushCard();
}
// Sends a real alert to this person's own devices and says what happened, so everyone can check their phone in seconds.
async function pushTest() {
  const out = $('#pushres'), say = h => { if (out) out.innerHTML = h; };
  if (DEMO) return say('Demo mode can\u2019t send real alerts.');
  say('Sending\u2026');
  try {
    const r = await fetch('/api/push/test', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({cid: G.ST().cid, idToken: await G.db().idToken()})}), j = await r.json();
    if (!r.ok && !j.results) return say('Not sent: ' + esc(j.error || 'error ' + r.status));
    const why = s => s >= 200 && s < 300 ? 'sent' : s === 404 || s === 410 ? 'this device\u2019s alert address expired: tap Turn off, then turn alerts on again' : s === 403 || s === 401 ? 'the alert service refused the site\u2019s key (keys changed?): tap Turn off, then turn alerts on again' : s === -1 ? 'couldn\u2019t reach the alert service' : 'refused (' + s + ')';
    const svc = h => /apple/.test(h) ? 'Apple' : /google|fcm/.test(h) ? 'Google (Android/Chrome)' : /mozilla/.test(h) ? 'Firefox' : /windows|notify/.test(h) ? 'Microsoft' : h;
    blog(`test alert: ${j.sent}/${(j.results || []).length} sent`);
    say((j.sent ? '<b>Sent.</b> It should show up in a few seconds (if it doesn\u2019t pop up while Switchback is open, lock the phone or switch apps and try again).' : '<b>Not delivered.</b>') +
      `<br>${(j.results || []).map(x => `${esc(svc(x.service))}: ${esc(why(x.status))}`).join('<br>')}`);
  } catch (e) { say('Not sent: ' + esc(e.message || String(e))); }
}
async function pushOff() {
  try { const reg = await navigator.serviceWorker.getRegistration(), s = await reg?.pushManager.getSubscription();
    if (s) { await G.db().set(`contests/${G.ST().cid}/push/${G.user().uid}`, {subs: {[await hashOf(s.endpoint)]: null}}, true); await s.unsubscribe(); } } catch (e) {}
  KNOWN.clear(); G.ST().pushOn = false; const el = $('#pushcard'); if (el) el.outerHTML = pushCard();
}

export {isIOS, standalone, pushOK, alertState, onAlerts, pushCard, pushState, pushOn, pushTest, pushOff};
