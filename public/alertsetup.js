// Getting phone alerts set up: the card a registered driver sees right after registering and under "Your next event"
// on Home, until alerts are on for that event. In Safari on an iPhone it's the steps to add Switchback to the home
// screen (the only place an iPhone allows alerts); anywhere alerts can be turned on, it's one button.
import {isIOS, standalone, pushOK, alertState, onAlerts} from './push.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const phone = isIOS || /Android/i.test(navigator.userAgent);
const safari = /Version\/[\d.]+.*Safari/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|GSA|FBA[NV]|Instagram/.test(navigator.userAgent);
const SKIP = cid => 'sb_alerts_skip_' + cid;
const skipped = cid => { try { return !!localStorage.getItem(SKIP(cid)); } catch (e) { return false; } };
const WHEN = 'when you\u2019re 2 runs away and when you\u2019re up';

// An empty place for the card. fillAlerts() puts the card in once it's known whether alerts are already on.
export const alertSlot = (cid, name, fresh = false) => phone && cid ? `<div class="alslot" data-alcid="${esc(cid)}" data-alname="${esc(name)}"${fresh ? ' data-alnew="1"' : ''}></div>` : '';
const seen = new Set();   // the steps scroll into view once, right after registering
export function fillAlerts() {
  document.querySelectorAll('.alslot').forEach(async el => {
    const {alcid: cid, alname: name, alnew} = el.dataset; let html = '';
    if (!skipped(cid)) { const s = await alertState(cid).catch(() => null); if (s && !s.on && !s.elsewhere) html = cardHTML(cid, name, !!alnew); }
    if (el.isConnected && el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; if (alnew && html && !seen.has(cid)) { seen.add(cid); el.scrollIntoView({behavior: 'smooth', block: 'nearest'}); } }
  });
}
// Looked up ahead of time, so the card is ready the moment a registration is saved.
export const warmAlerts = cid => { if (phone) alertState(cid).catch(() => {}); };

function cardHTML(cid, name, fresh) {
  const title = t => `<h3>${fresh ? 'Last step: get your run alerts' : t}</h3>`, skip = `<button type="button" class="linkbtn later" data-alskip="${esc(cid)}">Not for this event</button>`;
  const why = `<div class="sub">Get an alert on this phone ${WHEN} at ${esc(name)}.</div>`;
  if (isIOS && !standalone()) return `<div class="card alset">${title('Don\u2019t miss your run')}${why}<ol>
    ${safari ? '' : `<li><i>1</i><div>Open <b>${esc(location.host)}</b> in <b>Safari</b>.</div></li>`}
    <li><i>${safari ? 1 : 2}</i><div>${safari ? 'Tap' : 'There, tap'} <span class="k" aria-label="the three dots">\u2022\u2022\u2022</span> then <span class="k">Share</span>.<div class="sub">No dots? Tap the Share button in the toolbar.</div></div></li>
    <li><i>${safari ? 2 : 3}</i><div>Tap <span class="k">Add to Home Screen</span>, then <span class="k">Add</span>.</div></li>
    <li><i>${safari ? 3 : 4}</i><div>Open Switchback from your home screen, sign in, and tap <b>Turn on alerts</b>.</div></li></ol>${skip}</div>`;
  if (!pushOK()) return `<div class="card alset">${title('Don\u2019t miss your run')}${why}<p>This browser can\u2019t show alerts. ${isIOS ? 'Update your iPhone to iOS 16.4 or later.' : `Open <b>${esc(location.host)}</b> in Chrome to turn them on.`}</p>${skip}</div>`;
  if (Notification.permission === 'denied') return `<div class="card alset">${title('Alerts are blocked')}<p>Allow notifications for Switchback in your phone\u2019s settings to get an alert ${WHEN}.</p>${skip}</div>`;
  return `<div class="card alset">${title(standalone() ? 'One tap left' : 'Don\u2019t miss your run')}${why}<button type="button" class="btn pri big" data-a="pushon" data-cid="${esc(cid)}">Turn on alerts</button>${skip}</div>`;
}
// The home-screen app keeps its own sign-in, so the first time it opens the driver is signed out.
export const signInCard = () => phone && standalone() ? '<div class="card alset"><h3>Sign in to get your run alerts</h3><div class="sub">The home screen app has its own sign-in. After this you\u2019ll see your next event here.</div><a class="btn pri big" href="#/signin">Sign in</a></div>' : '';

onAlerts(fillAlerts);
document.addEventListener('click', e => { const b = e.target.closest?.('[data-alskip]'); if (!b) return; try { localStorage.setItem(SKIP(b.dataset.alskip), '1'); } catch (x) {} const el = b.closest('.alslot'); if (el) { el.innerHTML = ''; el.dataset.h = ''; } });
