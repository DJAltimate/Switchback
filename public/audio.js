// Sound effects and the competition's sound pack: the Web Audio engine (with the iPhone workarounds), the built-in
// beeps and chimes, custom sound clips, and which sound plays for which contest event.
// Moved out of app.js unchanged; app.js passes in what it owns (the database, live contest data, the shared clock).
import {slotOf, parseWav, fromB64, mapsToNotes} from './lib/sounds.js';
import {rankClass} from './lib/scoring.js';
import {blog} from './bugs.js';
const $ = s => document.querySelector(s);
let G = {db: () => null, ST: () => ({}), now: () => Date.now(), counting: () => false};
export function initAudio(g) { G = {...G, ...g}; }
let actx = null;
// ---------- sounds ----------
const SK = 'sb_sound', sset = {master: true, vol: 0.8, judging: true, queue: true, checkin: true, results: true};
try { Object.assign(sset, JSON.parse(localStorage.getItem(SK) || '{}')); } catch (e) {}
const saveSnd = () => { try { localStorage.setItem(SK, JSON.stringify(sset)); } catch (e) {} };
// iPhone/iPad Safari needs three things before Web Audio makes a sound: the sound engine must be unlocked inside a
// real tap (touchend/click, not pointerdown), it must be told to play like media so the side silent switch doesn't mute
// it, and it must be resumed after the phone locks or switches apps.
// iPhones break the sound system after a while in memory: a phone call, Siri, another app's audio, a long lock or a
// notification "interrupts" it, and often it never really comes back: it says it's running but nothing plays (its
// clock stops moving). Closing the app fixed it because that made a new one. So: when the sound system is interrupted,
// stuck, or the page was away for a while, the next tap throws it away and makes a fresh one.
let actxBad = false, hiddenSince = 0;
function newCtx() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  try { actx?.close?.(); } catch (e) {}
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  actx = new AC(); master = null; actxBad = false; unlocked = false;
  actx.onstatechange = () => { if (actx.state === 'interrupted' || actx.state === 'closed') actxBad = true; };
  blog?.('sound: new audio context');
  return actx;
}
function audio() {
  try {
    if (!actx) newCtx(); if (!actx) return null;
    if (actx.state !== 'running') actx.resume().catch(() => { actxBad = true; });
    return actx;
  } catch (e) { return null; }
}
// Stuck check: a running context's clock must move. Done on each tap (cheap), so a dead one is replaced right away.
let lastProbe = 0;
function audioHealth() {
  if (!actx) return;
  if ((actxBad || (hiddenSince && Date.now() - hiddenSince > 30e3)) && !G.counting()) { hiddenSince = 0; newCtx(); return; }   // never mid-countdown
  if (Date.now() - lastProbe < 2000) return; lastProbe = Date.now();
  const t = actx.currentTime;
  setTimeout(() => { if (actx && actx.state === 'running' && actx.currentTime === t) { actxBad = true; blog?.('sound: audio clock stuck, will reset on next tap'); } }, 300);
}
let unlocked = false, silentEl = null;
function silentWav() {   // 0.1 s of silence, built here so no file is needed
  const n = 4410, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, t) => [...t].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 44100, true); v.setUint32(28, 88200, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([b], {type: 'audio/wav'}));
}
function unlockAudio() {
  audioHealth(); const a = audio(); if (!a) return;
  try { const src = a.createBufferSource(); src.buffer = a.createBuffer(1, 1, 22050); src.connect(a.destination); src.start(0); } catch (e) {}
  // Older iPhones (before iOS 17) ignore audioSession: a looping silent media clip switches them to "playback" so the silent switch doesn't mute the beeps.
  if (silentEl && silentEl.paused) silentEl.play().catch(() => {});
  if (!navigator.audioSession && /iP(hone|ad|od)|Macintosh.*Mobile/.test(navigator.userAgent) && !silentEl) {
    try { silentEl = new Audio(silentWav()); silentEl.loop = true; silentEl.setAttribute('playsinline', ''); silentEl.volume = 0.01; silentEl.play().catch(() => { silentEl = null; }); } catch (e) {}
  }
  if (a.state === 'running') unlocked = true;
}
['touchend', 'click', 'keydown'].forEach(t => document.addEventListener(t, unlockAudio, {capture: true, passive: true}));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hiddenSince = Date.now(); if (document.visibilityState === 'visible' && actx && actx.state !== 'running') actx.resume().catch(() => { actxBad = true; }); if (silentEl && document.visibilityState === 'visible') silentEl.play().catch(() => {}); });
// notes: [freq, startSec, durSec, volume, waveType, slideRatio]
// All sounds go through one booster: a gain stage that makes them about 3x louder, then a limiter so loud
// sounds don't distort. Low notes also get a quiet copy an octave up, because phone speakers can barely play low tones.
let master = null;
function out(a) {
  if (master && master.context === a) return master;
  const boost = a.createGain(), lim = a.createDynamicsCompressor();
  boost.gain.value = 3.2; lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12;
  boost.connect(lim); lim.connect(a.destination); master = boost; return master;
}
let OSC_CAPTURE = null;   // while set, every oscillator made is also listed here, so scheduled sounds can be cancelled
let FORCE = false;        // previews on the sound pack page play even if this device has sound switched off

// ---------- the competition's sound pack ----------
// competitions/{id}/sounds/{slot}: an uploaded clip (16-bit mono WAV) or a designed tone. Loaded with the event, so
// the clips are already on the phone and ready to be booked on the audio clock like the built-in beeps.
// An event can pick a saved set instead (contest.soundSet). If that set is deleted, it falls back to the competition pack.
let PACK = {}, packKey = null, packUnsubs = [];
const clipCache = new Map();   // slot -> {ts, ctx, buf}
function stopPack() { packUnsubs.forEach(u => u()); packUnsubs = []; packKey = null; PACK = {}; }
function followPack(compId, setId) {
  const key = compId + '|' + setId; if (key === packKey) return; stopPack(); packKey = key; clipCache.clear();
  let comp = {}, set = {}, setThere = false; const pick = () => { PACK = setId && setThere ? set : comp; };
  const toMap = l => Object.fromEntries((l || []).filter(d => slotOf(d.id)).map(d => [d.id, d]));
  if (compId) packUnsubs.push(G.db().watch(`competitions/${compId}/sounds`, l => { comp = toMap(l); pick(); }));
  if (setId) { packUnsubs.push(G.db().watch('soundsets/' + setId, d => { setThere = !!d; pick(); })); packUnsubs.push(G.db().watch(`soundsets/${setId}/sounds`, l => { set = toMap(l); pick(); })); }
}
function clipBuffer(slot, d, a) {
  const c = clipCache.get(slot); if (c && c.ts === d.ts && c.ctx === a) return c.buf;
  try { const w = parseWav(fromB64(d.wav)); if (!w || !w.data.length) return null;
    const buf = a.createBuffer(1, w.data.length, w.rate); buf.getChannelData(0).set(w.data); clipCache.set(slot, {ts: d.ts, ctx: a, buf}); return buf;
  } catch (e) { blog?.('sound: could not read the ' + slot + ' clip'); return null; }
}
function playDoc(slot, d, delay = 0) {
  const sl = slotOf(slot), cat = sl?.cat || 'judging', gain = Math.max(0, Math.min(2, Number(d.gain ?? 1)));
  if (!FORCE && (!sset.master || !sset[cat])) return true;
  if (d.kind === 'tone') { play(cat, mapsToNotes(d.notes).map(n => [n[0], n[1], n[2], n[3] * gain, n[4], n[5] || undefined]), delay); return true; }
  if (d.kind !== 'file') return false;
  const a = audio(); if (!a) return true; const buf = clipBuffer(slot, d, a); if (!buf) return false;
  const src = a.createBufferSource(), g = a.createGain(); src.buffer = buf; g.gain.value = 0.42 * gain * sset.vol;
  src.connect(g); g.connect(out(a)); src.start(a.currentTime + 0.005 + Math.max(0, delay)); OSC_CAPTURE?.push(src); return true;
}
const custom = (slot, delay = 0) => !!PACK[slot] && playDoc(slot, PACK[slot], delay);
// The sound pack page: play a slot as saved (doc), as the built-in (null), or a whole countdown. Returns a stop function.
const BUILTIN_FN = {cd: builtinLowP, go: d => builtinHigh(d), warn30: d => play('judging', [[880, d, 0.1, 0.28], [880, d + 0.16, 0.1, 0.28]]), tick: d => play('judging', [[1000, d, 0.05, 0.16, 'triangle']]),
  timeup: d => play('judging', [[220, d, 1.3, 0.35, 'sawtooth'], [110, d, 1.3, 0.25, 'square']]), pointout: () => builtinPointOut(), called: () => dingDong(), ondeck: () => onDeckChime()};
function builtinLowP(d) { builtinLow(d); }
let PREV = [];
function stopPreview() { PREV.forEach(o => { try { o.stop(); } catch (e) {} }); PREV = []; }
function previewSlot(slot, d, opt = {}) {
  unlockAudio(); stopPreview(); FORCE = true; OSC_CAPTURE = [];
  try {
    const one = (k, doc, at) => { if (doc) { if (!playDoc(k, doc, at)) BUILTIN_FN[k]?.(at); } else BUILTIN_FN[k]?.(at); };
    if (opt.countdown) { const docs = opt.docs || {}; [0, 1, 2].forEach(i => one('cd', docs.cd, 0.1 + i)); one('go', docs.go, 3.1); }
    else one(slot, d, 0.02);
  } finally { PREV = OSC_CAPTURE || []; OSC_CAPTURE = null; FORCE = false; }
}
function play(cat, notes, delay = 0) {
  if (!FORCE && (!sset.master || !sset[cat])) return; const a = audio(); if (!a) return; const t0 = a.currentTime + Math.max(0, delay), dest = out(a);
  const tone = (f, st, d, vol, type, slide) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, st); if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, st + d);
    g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(vol, st + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, st + d);
    o.connect(g); g.connect(dest); o.start(st); o.stop(st + d + 0.02); OSC_CAPTURE?.push(o);
  };
  notes.forEach(([f, t, d, v, type, slide]) => {
    const st = t0 + t, vol = Math.max(0.0002, (v || 0.25) * sset.vol);
    tone(f, st, d, vol, type, slide);
    if (f < 520) tone(f * 2, st, d, vol * 0.55, type, slide);
  });
}
const PENTA = [1760, 1976, 2349, 2637, 3136];
// A competition's sound pack replaces these. custom() plays the replacement and returns true, or returns false for the built-in.
const builtinLow = (delay = 0) => play('judging', [[440, 0, 0.16, 0.3]], delay);
const beepLow = (delay = 0) => custom('cd', delay) || builtinLow(delay);
// GO: a bright A major 9 chord (A, C#, E, G#, B), each note played by one square and two slightly detuned sawtooth
// voices so it cuts through outdoors. It holds for about half its length, then fades.
const beepHigh = (delay = 0) => custom('go', delay) || builtinHigh(delay);
const builtinHigh = (delay = 0) => {
  if (!FORCE && (!sset.master || !sset.judging)) return; const a = audio(); if (!a) return; const st = a.currentTime + 0.01 + Math.max(0, delay), d = 1.05, dest = out(a);
  [[880, 0.14], [1108.73, 0.11], [1318.51, 0.11], [1661.22, 0.09], [1975.53, 0.08]].forEach(([f, amp]) =>
    [['square', 1], ['sawtooth', 1.0035], ['sawtooth', 0.9965]].forEach(([type, det]) => {
      const o = a.createOscillator(), g = a.createGain(), v = Math.max(0.0002, amp * 0.6 * sset.vol);
      o.type = type; o.frequency.setValueAtTime(f * det, st);
      g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(v, st + 0.008); g.gain.setValueAtTime(v, st + d * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, st + d);
      o.connect(g); g.connect(dest); o.start(st); o.stop(st + d + 0.03); OSC_CAPTURE?.push(o);
    }));
};
const clink = (i, low) => { const f = PENTA[(i < 0 ? 0 : i) % PENTA.length] * (low ? 0.72 : 1); play('judging', [[f, 0, 0.09, 0.22, 'triangle'], [f * 1.5, 0, 0.07, 0.12]]); };
const builtinTick = () => play('judging', [[1000, 0, 0.05, 0.16, 'triangle']]);
const warnTick = () => custom('tick') || builtinTick();
const builtinWarn = () => play('judging', [[880, 0, 0.1, 0.28], [880, 0.16, 0.1, 0.28]]);
const doubleBeep = () => custom('warn30') || builtinWarn();
const builtinEnd = () => play('judging', [[220, 0, 1.3, 0.35, 'sawtooth'], [110, 0, 1.3, 0.25, 'square']]);
const buzzerEnd = () => custom('timeup') || builtinEnd();
const pointOutSnd = () => custom('pointout') || builtinPointOut();
const builtinPointOut = () => play('judging', [[180, 0, 0.5, 0.3, 'sawtooth', 0.6], [392, 0.55, 0.25, 0.28, 'triangle', 0.9], [330, 0.85, 0.25, 0.28, 'triangle', 0.9], [262, 1.15, 0.55, 0.28, 'triangle', 0.8]]);
const submitChime = () => play('judging', [[784, 0, 0.18, 0.25], [1047, 0.12, 0.35, 0.25]]);
const undoBloop = () => play('judging', [[500, 0, 0.16, 0.25, 'sine', 0.6]]);
const pauseSnd = () => play('judging', [[880, 0, 0.18, 0.5, 'triangle', 0.8], [587, 0.2, 0.3, 0.5, 'triangle', 0.8]]);    // down: clock held
const resumeSnd = () => play('judging', [[587, 0, 0.18, 0.5, 'triangle', 0.8], [880, 0.2, 0.3, 0.5, 'triangle', 0.8]]);   // up: clock running
const dingDong = () => play('queue', [[784, 0, 0.4, 0.3], [587, 0.4, 0.7, 0.3]]);
const onDeckChime = () => play('queue', [[660, 0, 0.3, 0.12]]);
const calledSnd = () => custom('called') || dingDong();
const deckSnd = () => custom('ondeck') || onDeckChime();
const thunk = () => play('queue', [[110, 0, 0.28, 0.4, 'sine', 0.5]]);
const reliefAlert = () => play('queue', [[988, 0, 0.12, 0.3, 'square'], [988, 0.2, 0.12, 0.3, 'square'], [988, 0.4, 0.12, 0.3, 'square']]);
const checkTick = () => play('checkin', [[1500, 0, 0.035, 0.14, 'triangle']]);
const presentTick = () => play('checkin', [[1900, 0, 0.04, 0.14, 'triangle'], [2400, 0.05, 0.04, 0.1, 'triangle']]);
const popNew = () => play('checkin', [[600, 0, 0.14, 0.2, 'sine', 1.7]]);
const leaderFanfare = () => play('results', [[523, 0, 0.12, 0.28, 'square'], [659, 0.12, 0.12, 0.28, 'square'], [784, 0.24, 0.12, 0.28, 'square'], [1047, 0.36, 0.45, 0.28, 'square']]);
const classSting = () => play('results', [[392, 0, 0.16, 0.3, 'triangle'], [523, 0.16, 0.16, 0.3, 'triangle'], [659, 0.32, 0.16, 0.3, 'triangle'], [784, 0.48, 0.16, 0.3, 'triangle'], [1047, 0.64, 0.8, 0.3, 'triangle']]);

function sndPanel() {
  const p = $('#snd'), cats = [['judging', 'Judging'], ['queue', 'Queue and run control'], ['checkin', 'Check-in and admin'], ['results', 'TV and results']];
  p.innerHTML = `<label class="f" style="margin-top:0"><input type="checkbox" data-sn="master" ${sset.master ? 'checked' : ''}> Sound on</label>
  <label class="f">Volume</label><input type="range" min="0" max="1" step="0.05" data-sn="vol" value="${sset.vol}" style="width:100%">
  <div style="margin-top:8px">${cats.map(([k, l]) => `<label style="display:block;margin:6px 0"><input type="checkbox" data-sn="${k}" ${sset[k] ? 'checked' : ''}> ${l}</label>`).join('')}</div>
  ${/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)) ? '<p class="sub">iPhone or iPad: tap Test sounds once to switch sound on, and use the side volume buttons. Sound only plays while this page is open on screen.</p>' : ''}
  <div class="row" style="margin-top:8px"><button class="btn sm" data-a="sndtest">Test sounds</button><button class="btn sm" data-a="sndpanel">Close</button></div>`;
  p.hidden = !p.hidden;
}
function runSounds(prev, now, tab) {
  now.forEach(r => { const p = prev[r.id]; if (!p) return;
    if (r.state === 'called' && p.state !== 'called' && ['judge', 'tv', 'run', 'live'].includes(tab)) calledSnd();
    if ((r.skips || 0) > (p.skips || 0) && ['run', 'tv', 'judge'].includes(tab)) thunk(); });
}
function resultSounds(tab) {
  if (!(G.ST().loaded?.runs && G.ST().loaded?.scores) || !G.ST().c) return;
  const leaders = {}, done = {};
  (G.ST().c.classes || []).forEach(k => { const rows = rankClass(G.ST().scores.filter(s => s.classId === k.id)); leaders[k.id] = rows[0]?.id || '';
    const rs = G.ST().runs.filter(r => r.classId === k.id && !r.left); done[k.id] = rs.length > 0 && rows.length > 0 && rs.every(r => r.state === 'done'); });
  if (G.ST().prevLeaders && ['tv', 'results', 'live'].includes(tab)) {
    let fin = false, lead = false;
    for (const k in leaders) { if (leaders[k] && leaders[k] !== G.ST().prevLeaders[k]) lead = true; if (done[k] && !G.ST().prevDone[k]) fin = true; }
    G.ST().pFin = G.ST().pFin || fin; G.ST().pLead = G.ST().pLead || lead;
    if (G.ST().pFin || G.ST().pLead) { clearTimeout(G.ST().rsT); G.ST().rsT = setTimeout(() => { if (G.ST().pFin) classSting(); else if (G.ST().pLead) leaderFanfare(); G.ST().pFin = G.ST().pLead = false; }, 800); }
  }
  G.ST().prevLeaders = leaders; G.ST().prevDone = done;
}


// Lets the countdown cancel the beeps it scheduled if the run is called off.
export function oscCapture() { OSC_CAPTURE = []; }
export function oscTake() { const o = OSC_CAPTURE || []; OSC_CAPTURE = null; return o; }
export const audioState = () => actx ? actx.state : null;
export {pauseSnd, resumeSnd, sset, saveSnd, audio, unlockAudio, stopPack, followPack, stopPreview, previewSlot, beepLow, beepHigh, clink, warnTick, doubleBeep, buzzerEnd, pointOutSnd, submitChime, undoBloop, dingDong, onDeckChime, deckSnd, reliefAlert, checkTick, presentTick, popNew, sndPanel, runSounds, resultSounds};
