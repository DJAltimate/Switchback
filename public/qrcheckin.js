// QR check-in: a driver's check-in code, scanning it at the table, and the driver's own card.
// Moved out of app.js unchanged; app.js passes in what it owns through G (live getters).
import {paint} from './lib/paint.js';
import {dingDong, onDeckChime} from './audio.js';
import {myAnswer} from './runflow.js';
import {qrSVG} from './lib/qr.js';
let G = {};
export function initQrCheckin(g) { G = g; }
// ---------- QR check-in ----------
// Each registrant's code is a link: /#/c/<event>/ck/<their id>. An organizer who scans it (in the app, or with the
// phone's camera app, which opens the link) checks that person in. Anyone else opening it just sees the event.
const ckLink = (uid, cid) => `${location.origin}/#/c/${cid}/ck/${uid}`;
function ckCodeHTML(uid, cid = G.ST.cid) { return `<div class="qrbox">${qrSVG(ckLink(uid, cid), {px: 5})}<div class="sub">Show this at the check-in table</div></div>`; }
async function ckTab() {
  const body = G.$('#tabbody'), id = location.hash.split('/')[4] || '';
  if (!G.CAN('present')) { paint(body, G.user && id === G.user.uid ? `<div class="card center"><h2>Your check-in code</h2>${ckCodeHTML(G.user.uid)}</div>` : '<div class="card">This is a check-in code. Show it at the check-in table.</div>'); return; }
  if (!G.ST.loaded.entries) { paint(body, '<div class="card">Loading\u2026</div>'); return; }
  const e = G.entryById(id);
  if (!e) { paint(body, '<div class="card"><h2>Code not recognized</h2><p>This code isn\u2019t for someone registered at this event.</p></div>'); return; }
  if (G.ST.ckDone !== e.id) { G.ST.ckDone = e.id; if (!e.present) await G.setPresent(e); }
  const ee = G.entryById(id) || e, ss = G.slotsFor(ee), owe = ss.filter(s => !s.free && !s.run.paid).reduce((x, s) => x + s.fee, 0), tech = ss.filter(s => !s.run.tech).length;
  paint(body, `<div class="card ckok"><div class="big">\u2713</div><h2>${G.esc(ee.name)} is checked in</h2>
    <p>${ss.length} run${ss.length === 1 ? '' : 's'}${owe ? ` \u00b7 <b>owes $${owe}</b>` : ' \u00b7 paid'}${tech ? ` \u00b7 <b>${tech} need${tech === 1 ? 's' : ''} tech</b>` : ' \u00b7 teched'}</p>
    <div class="row"><a class="btn pri" href="#/c/${G.ST.cid}/checkin" data-a="ckopen" data-id="${ee.id}">Open in Check-in</a><button class="btn" data-a="ckscan">Scan the next code</button></div></div>`);
}
let scanStream = null;
async function ckScan() {
  if (!('BarcodeDetector' in window)) return G.toast('This browser can\u2019t scan codes. Use the phone\u2019s Camera app: point it at the code and tap the link. It opens Switchback and checks them in.', null, 9000);
  const ov = document.createElement('div'); ov.className = 'scanov'; ov.innerHTML = '<video playsinline muted></video><div class="scanbox"></div><p>Point at a check-in code</p><button class="btn" data-a="ckscanx">Close</button>'; document.body.appendChild(ov);
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}}); const v = ov.querySelector('video'); v.srcObject = scanStream; await v.play();
    const det = new BarcodeDetector({formats: ['qr_code']});
    const tick = async () => { if (!scanStream) return; try { const r = await det.detect(v), m = r.map(x => /#\/c\/([\w-]+)\/ck\/([\w-]+)/.exec(x.rawValue)).find(Boolean);
      if (m) { ckScanStop(); if (m[1] !== G.ST.cid) return G.toast('That code is for a different event.'); dingDong(); location.hash = `#/c/${m[1]}/ck/${m[2]}`; return; } } catch (e) {} requestAnimationFrame(tick); };
    tick();
  } catch (e) { ckScanStop(); G.toast('Couldn\u2019t open the camera: ' + e.message); }
}
function ckScanStop() { scanStream?.getTracks().forEach(t => t.stop()); scanStream = null; document.querySelector('.scanov')?.remove(); }
function myCard() {
  const m = G.myRuns(); if (!m.length) return '';
  return `<div class="card mine ${m.some(x => x.lvl >= 2) ? 'hot' : ''}"><h3>Your runs</h3>${m.map(x => `<div class="mrow lv${x.lvl}"><b>${G.esc(x.cls)}${x.driver ? ` <span class="sub">${x.driver}</span>` : ''}</b><span>${G.esc(x.text)}${x.r.state === 'called' ? G.noShowTimer(x.r) : ''}</span>${myAnswer(x.r)}</div>`).join('')}
  ${'Notification' in window || navigator.vibrate ? '<p class="sub">Keep this page open: your phone will beep when you\u2019re on deck.</p>' : ''}</div>`;
}
function myAlerts() {
  if (!G.user || !G.ST.c || !G.ST.loaded?.runs) return;
  const now = {}; G.myRuns().forEach(x => { now[x.r.id] = x; });
  if (G.ST.myPrev) Object.values(now).forEach(x => {
    const was = G.ST.myPrev[x.r.id] || 0;
    if (x.lvl > was && x.lvl >= 2 && x.lvl <= 3) {
      if (x.lvl === 3) dingDong(); else onDeckChime();
      try { navigator.vibrate?.(x.lvl === 3 ? [300, 120, 300, 120, 300] : [200, 100, 200]); } catch (e) {}
      G.toast(`${x.cls}: ${x.text}`, null, 12000);
    }
  });
  G.ST.myPrev = Object.fromEntries(Object.values(now).map(x => [x.r.id, x.lvl]));
}

export {ckCodeHTML, ckTab, ckScan, ckScanStop, myCard, myAlerts};
