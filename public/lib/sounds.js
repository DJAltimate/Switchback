// Sound packs: one set of replacement sounds per competition, shared by all its events.
// Each sound is either an uploaded clip (stored as a small mono WAV, base64) or a designed tone (a list of notes).
// Pure helpers only, so they can be tested without a browser.

export const RATE = 24000;   // clips are stored at this rate: plenty for beeps and voices, small enough to sync fast
export const SLOTS = [
  {k: 'cd', name: '3, 2, 1 beep', cat: 'judging', when: 'Plays on 3, 2 and 1 before GO. Keep it under a second: the next one starts a second later.', max: 0.95},
  {k: 'go', name: 'GO', cat: 'judging', when: 'Plays the moment the run starts.', max: 3},
  {k: 'warn30', name: '30 and 10 seconds left', cat: 'judging', when: 'Plays when 30 seconds and 10 seconds are left on the clock.', max: 2},
  {k: 'tick', name: 'Last-seconds tick', cat: 'judging', when: 'Plays each second from 9 down to 1. Keep it short.', max: 0.6},
  {k: 'timeup', name: 'Time’s up', cat: 'judging', when: 'Plays when the clock runs out.', max: 3},
  {k: 'pointout', name: 'Point out', cat: 'judging', when: 'Plays when a driver reaches the point-out limit.', max: 3},
  {k: 'called', name: 'Called to the line', cat: 'queue', when: 'Plays on judges’ screens and the TV when a driver is called to the line.', max: 3},
  {k: 'ondeck', name: 'On deck', cat: 'queue', when: 'Plays when the on-deck list changes, and on a driver’s phone when their run moves.', max: 2},
];
export const SLOT_KEYS = SLOTS.map(s => s.k);
export const slotOf = k => SLOTS.find(s => s.k === k) || null;

// The built-in sounds as notes, so the tone designer can start from them. [freq, start, length, volume, wave, slide]
export const BUILTIN_NOTES = {
  cd: [[440, 0, 0.16, 0.3]],
  go: [[880, 0, 1.05, 0.14, 'square'], [1108.73, 0, 1.05, 0.11, 'square'], [1318.51, 0, 1.05, 0.11, 'square'], [1661.22, 0, 1.05, 0.09, 'square'], [1975.53, 0, 1.05, 0.08, 'square']],
  warn30: [[880, 0, 0.1, 0.28], [880, 0.16, 0.1, 0.28]],
  tick: [[1000, 0, 0.05, 0.16, 'triangle']],
  timeup: [[220, 0, 1.3, 0.35, 'sawtooth'], [110, 0, 1.3, 0.25, 'square']],
  pointout: [[180, 0, 0.5, 0.3, 'sawtooth', 0.6], [392, 0.55, 0.25, 0.28, 'triangle', 0.9], [330, 0.85, 0.25, 0.28, 'triangle', 0.9], [262, 1.15, 0.55, 0.28, 'triangle', 0.8]],
  called: [[784, 0, 0.4, 0.3], [587, 0.4, 0.7, 0.3]],
  ondeck: [[660, 0, 0.3, 0.12]],
};

// Firestore can't store arrays inside arrays, so notes are saved as small maps.
export const WAVES = ['sine', 'triangle', 'square', 'sawtooth'];
const clamp = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
export function cleanNote(n) {
  const a = Array.isArray(n) ? {f: n[0], t: n[1], d: n[2], v: n[3], w: n[4], s: n[5]} : (n || {});
  const out = {f: Math.round(clamp(a.f, 40, 8000, 440) * 100) / 100, t: clamp(a.t, 0, 3, 0), d: clamp(a.d, 0.02, 3, 0.2), v: clamp(a.v, 0.02, 0.5, 0.25), w: WAVES.includes(a.w) ? a.w : 'sine'};
  const s = Number(a.s); if (s && Number.isFinite(s) && s !== 1) out.s = clamp(s, 0.25, 4, 1);
  return out;
}
export const notesToMaps = notes => (notes || []).slice(0, 16).map(cleanNote);
export const mapsToNotes = maps => (maps || []).map(cleanNote).map(n => [n.f, n.t, n.d, n.v, n.w, n.s || 0]);
export const notesLength = maps => (maps || []).reduce((m, n) => Math.max(m, (Number(n.t) || 0) + (Number(n.d) || 0)), 0);

// Note names for the designer: C2 to C8.
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const midiFreq = m => 440 * Math.pow(2, (m - 69) / 12);
export const NOTE_LIST = Array.from({length: 73}, (_, i) => { const m = 36 + i; return {m, name: NAMES[m % 12] + (Math.floor(m / 12) - 1), f: Math.round(midiFreq(m) * 100) / 100}; });
export function nearestNote(f) { const m = Math.round(69 + 12 * Math.log2(f / 440)); return NOTE_LIST.find(n => n.m === m) || null; }
export const isNoteFreq = f => { const n = nearestNote(f); return !!n && Math.abs(n.f - f) < 0.02; };
// Chord shapes (semitones above the root).
export const CHORDS = {major: [0, 4, 7], minor: [0, 3, 7], power: [0, 7, 12], major7: [0, 4, 7, 11], sus4: [0, 5, 7], octave: [0, 12]};

// ---------- clip processing ----------
// Mixes to mono, trims silence at both ends, keeps at most maxSec (fading out if it had to cut), and sets the peak
// to a standard level so every upload is about as loud as the built-in sounds.
export function shapeClip(chans, rate, maxSec = 3) {
  const n = chans[0]?.length || 0, mono = new Float32Array(n);
  chans.forEach(c => { for (let i = 0; i < n; i++) mono[i] += c[i] / chans.length; });
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(mono[i]));
  if (peak < 0.003) return null;   // silent file
  const on = Math.max(0.004, peak * 0.06), off = Math.max(0.002, peak * 0.01);
  let a = 0; while (a < n && Math.abs(mono[a]) < on) a++;
  let b = n - 1; while (b > a && Math.abs(mono[b]) < off) b--;
  a = Math.max(0, a - Math.round(rate * 0.003));   // keep 3 ms before the attack
  const cut = b - a + 1 > maxSec * rate, len = Math.min(b - a + 1, Math.round(maxSec * rate)), outA = new Float32Array(len), gain = 0.95 / peak;
  const fin = Math.min(len, Math.round(rate * 0.002)), fout = Math.min(len, Math.round(rate * (cut ? 0.04 : 0.006)));
  for (let i = 0; i < len; i++) {
    let g = gain; if (i < fin) g *= i / fin; if (i >= len - fout) g *= (len - 1 - i) / fout;
    outA[i] = mono[a + i] * g;
  }
  return {data: outA, sec: len / rate, trimmedStart: a / rate, cut};
}
// Plain linear resampling, used only when the browser can't render at the storage rate itself.
export function resample(data, from, to) {
  if (from === to) return data;
  const len = Math.max(1, Math.round(data.length * to / from)), out = new Float32Array(len), r = from / to;
  // Average over the source span first when shrinking, so high tones don't fold back as noise.
  const w = Math.max(1, Math.floor(r));
  for (let i = 0; i < len; i++) {
    const x = i * r, j = Math.floor(x), fr = x - j;
    let s0 = 0, s1 = 0; for (let k = 0; k < w; k++) { s0 += data[Math.min(data.length - 1, j + k)] || 0; s1 += data[Math.min(data.length - 1, j + 1 + k)] || 0; }
    out[i] = (s0 * (1 - fr) + s1 * fr) / w;
  }
  return out;
}
export function encodeWav(data, rate = RATE) {
  const n = data.length, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer), w = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, data[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return b;
}
// Reads back the 16-bit mono WAVs this app writes (and any plain 16-bit PCM WAV).
export function parseWav(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), tag = o => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (bytes.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  let o = 12, rate = 0, ch = 1, bits = 16, fmt = 0;
  while (o + 8 <= bytes.length) {
    const id = tag(o), sz = v.getUint32(o + 4, true);
    if (id === 'fmt ') { fmt = v.getUint16(o + 8, true); ch = v.getUint16(o + 10, true); rate = v.getUint32(o + 12, true); bits = v.getUint16(o + 22, true); }
    if (id === 'data') {
      if (fmt !== 1 || bits !== 16 || !rate) return null;
      const n = Math.floor(Math.min(sz, bytes.length - o - 8) / 2 / ch), data = new Float32Array(n);
      for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < ch; c++) s += v.getInt16(o + 8 + (i * ch + c) * 2, true); data[i] = s / ch / 0x8000; }
      return {rate, data};
    }
    o += 8 + sz + (sz & 1);
  }
  return null;
}
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function toB64(bytes) {
  let s = ''; for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2], n = (a << 16) | ((b || 0) << 8) | (c || 0);
    s += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (b === undefined ? '=' : B64[n >> 6 & 63]) + (c === undefined ? '=' : B64[n & 63]);
  } return s;
}
export function fromB64(s) {
  s = String(s || '').replace(/[^A-Za-z0-9+/]/g, ''); const out = new Uint8Array(Math.floor(s.length * 3 / 4)); let j = 0;
  for (let i = 0; i < s.length; i += 4) {
    const n = (B64.indexOf(s[i]) << 18) | (B64.indexOf(s[i + 1]) << 12) | ((s[i + 2] ? B64.indexOf(s[i + 2]) : 0) << 6) | (s[i + 3] ? B64.indexOf(s[i + 3]) : 0);
    if (j < out.length) out[j++] = n >> 16 & 255; if (s[i + 2] && j < out.length) out[j++] = n >> 8 & 255; if (s[i + 3] && j < out.length) out[j++] = n & 255;
  }
  return out.slice(0, j);
}
// What gets saved for an uploaded clip. Max about 3 s at 24 kHz: under 200 KB of text.
export function clipDoc(shaped, name, uid) {
  return {kind: 'file', wav: toB64(encodeWav(shaped.data, RATE)), sec: Math.round(shaped.sec * 100) / 100, name: String(name || 'sound').slice(0, 80), gain: 1, by: uid || '', ts: Date.now()};
}
export function toneDoc(maps, uid, gain = 1) {
  const notes = notesToMaps(maps);
  return {kind: 'tone', notes, sec: Math.round(notesLength(notes) * 100) / 100, gain, by: uid || '', ts: Date.now()};
}
