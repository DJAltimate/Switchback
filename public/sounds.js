import {ask} from './lib/ask.js';
import {SLOTS, slotOf, RATE, BUILTIN_NOTES, notesToMaps, NOTE_LIST, nearestNote, isNoteFreq, CHORDS, midiFreq, shapeClip, resample, clipDoc, toneDoc, notesLength} from './lib/sounds.js';
// The sound pack page (#/k/{competition}/sounds): moderators replace the countdown and timer sounds for every event
// in their competition, by uploading short clips or by building a tone from notes.
let G = {}, PAGE = null;
// Saved sets: soundsets/{id} = {name, compId (the competition that owns it), shareAll, slots}, with the sounds in
// soundsets/{id}/sounds/{slot}. A set can be loaded into a competition's pack, or picked by a single event.
let SETS = [], setsUnsub = null; const setL = new Set();
export function watchSets() {
  if (setsUnsub) return;
  setsUnsub = G.db().watch('soundsets', l => { SETS = (l || []).sort((a, b) => String(a.name).localeCompare(String(b.name))); setL.forEach(f => { try { f(); } catch (e) {} }); });
}
export const onSets = f => { setL.add(f); return () => setL.delete(f); };
// Sets this person can use for a competition: its own, ones shared with everyone, and ones from other competitions they moderate.
export const visibleSets = compId => SETS.filter(x => x.compId === compId || x.shareAll || G.user()?.admin || G.isMod(x.compId));
export const setById = id => SETS.find(x => x.id === id) || null;
const slug = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'set';
const $ = s => document.querySelector(s);
const esc = s => G.esc(s);
const WAVE_NAMES = {sine: 'Smooth', triangle: 'Soft', square: 'Bright', sawtooth: 'Buzzy'};
const SLIDES = [[0, 'None'], [2, 'Up an octave'], [1.5, 'Up a little'], [0.8, 'Down a little'], [0.5, 'Down an octave']];

export function initSounds(deps) {
  G = deps;
  document.addEventListener('click', e => { const t = e.target.closest('[data-sd]'); if (t && PAGE) click(t); });
  document.addEventListener('input', e => { const t = e.target.closest('[data-sx]'); if (t && PAGE) edit(t, false); });
  document.addEventListener('change', e => { const t = e.target.closest('[data-sx],[data-sf]'); if (!t || !PAGE) return; if (t.dataset.sf) upload(t); else edit(t, true); });
}

export function soundsPage(app, unsubs, compId) {
  PAGE = {compId, docs: {}, loaded: false, open: null, draft: null, busy: ''};
  const db = G.db();
  const draw = () => {
    if (!PAGE || PAGE.compId !== compId) return;
    app.innerHTML = view();
  };
  PAGE.draw = draw;
  unsubs.push(db.watch('competitions/' + compId, c => { PAGE.comp = c; if (c) G.theme(c.theme || ''); draw(); }));
  unsubs.push(db.watch(`competitions/${compId}/sounds`, l => { PAGE.docs = Object.fromEntries((l || []).filter(d => slotOf(d.id)).map(d => [d.id, d])); PAGE.loaded = true; if (!PAGE.open) draw(); else statusOnly(); }));
  watchSets(); unsubs.push(onSets(() => { if (PAGE && !PAGE.open) draw(); }));
  unsubs.push(() => { G.stop(); PAGE = null; });
  draw();
}
const canEdit = () => { const u = G.user(), c = PAGE?.comp; if (!u || !c) return false; return !!u.admin || (u.verified !== false && (c.modEmails || []).includes(String(u.email || '').toLowerCase())); };

function view() {
  const c = PAGE.comp;
  if (!c || !PAGE.loaded) return '<h1>Sound pack</h1>' + G.sk(4);
  const ed = canEdit();
  return `<p><a href="#/k/${esc(PAGE.compId)}">← ${esc(c.name)}</a></p><h1>Sound pack</h1>
  <p class="sub">These sounds play at every ${esc(c.name)} event: on judges’ phones, the TV, and drivers’ phones. Replace any of them by uploading a short clip or designing a tone. Anything you don’t replace keeps the built-in sound.</p>
  <div class="row"><button class="btn" data-sd="cdall">▶ Play the countdown</button><span class="sub">3, 2, 1, GO with this pack, at real speed.</span></div>
  ${!ed ? '<div class="note">Only this competition’s moderators can change its sounds.</div>' : ''}
  ${setsCard(ed)}
  <h2>Sounds in this pack</h2>
  ${SLOTS.map(s => slotCard(s, ed)).join('')}
  ${ed ? `<div class="card"><h3>Tips</h3><p class="sub">Make clips in any audio app (GarageBand, Audacity, a voice memo) and save them as MP3, WAV or M4A. Silence at the start is trimmed off automatically so the sound lands exactly on the second, and each clip is set to the same loudness as the built-in sounds. Up to ${'3'} seconds are kept. Phone speakers are weak below about 300 Hz, so deep booms come out quiet: give low sounds some higher notes too. Run a device check on each phone after changing sounds.</p></div>` : ''}`;
}
function setsCard(ed) {
  const sets = visibleSets(PAGE.compId), mine = x => x.compId === PAGE.compId;
  const use = id => (G.contests() || []).filter(e => e.soundSet === id).length;
  return `<div class="card"><h3>Saved sets</h3><p class="sub">Keep named sets of sounds, such as Standard, Halloween or Finals night. Load one into this pack, or pick one for a single event under that event’s Setup → Sounds.</p>
  ${sets.map(x => { const n = (x.slots || []).length, from = mine(x) ? '' : (G.compName(x.compId) || 'another competition'), u = use(x.id);
    return `<div class="setrow"><div class="grow"><b>${esc(x.name)}</b> <span class="sub">${n ? `${n} custom sound${n > 1 ? 's' : ''}` : 'all built-in'}${from ? ` · from ${esc(from)}` : ''}${u ? ` · used by ${u} event${u > 1 ? 's' : ''}` : ''}</span>
      ${ed && mine(x) ? `<label class="sub" style="display:block"><input type="checkbox" data-sx="share" data-id="${x.id}" ${x.shareAll ? 'checked' : ''}> Share with all competitions</label>` : (x.shareAll ? '<span class="pill">shared</span>' : '')}</div>
      <div class="row wrap"><button class="btn sm" data-sd="setplay" data-id="${x.id}">▶ Countdown</button>${ed ? `<button class="btn sm" data-sd="setload" data-id="${x.id}">Load into this pack</button>` : ''}${ed && mine(x) ? `<button class="btn sm warn" data-sd="setdel" data-id="${x.id}">Delete</button>` : ''}</div></div>`; }).join('') || '<p class="muted">No saved sets yet.</p>'}
  ${ed ? '<button class="btn" data-sd="setsave">Save this pack as a set…</button>' : ''}</div>`;
}
async function setSounds(id) { return Object.fromEntries((await G.db().list(`soundsets/${id}/sounds`)).filter(d => slotOf(d.id)).map(d => [d.id, d])); }
async function saveSet() {
  const name = ((await ask({title: 'Save as a set', message: 'Name for this set of sounds:', placeholder: 'Halloween', ok: 'Save'})) || '').trim().slice(0, 60); if (!name) return;
  const db = G.db(), same = SETS.find(x => x.compId === PAGE.compId && x.name.toLowerCase() === name.toLowerCase());
  if (same && !confirm(`Replace the saved set "${same.name}" with this pack's sounds?`)) return;
  const id = same?.id || slug(name) + '-' + Math.random().toString(36).slice(2, 7), docs = PAGE.docs, keys = Object.keys(docs);
  try {
    await db.set('soundsets/' + id, {name, compId: PAGE.compId, shareAll: !!same?.shareAll, slots: keys, by: G.user()?.uid || '', ts: Date.now()}, false);
    for (const k of keys) { const {id: _i, ...d} = docs[k]; await db.set(`soundsets/${id}/sounds/${k}`, d, false); }
    for (const k of (same?.slots || [])) if (!keys.includes(k)) await db.del(`soundsets/${id}/sounds/${k}`);
    G.toast(`Saved the set "${name}".`);
  } catch (e) { G.toast('Could not save the set. Check the connection.'); }
}
async function loadSet(id) {
  const x = setById(id); if (!x) return;
  if (!confirm(`Replace this competition's sounds with the set "${x.name}"? Every event that uses the competition pack changes right away. Save the current pack as a set first if you want to keep it.`)) return;
  const db = G.db();
  try {
    const docs = await setSounds(id);
    for (const k of Object.keys(docs)) { const {id: _i, ...d} = docs[k]; await db.set(`competitions/${PAGE.compId}/sounds/${k}`, {...d, ts: Date.now()}, false); }
    for (const k of Object.keys(PAGE.docs)) if (!docs[k]) await db.del(`competitions/${PAGE.compId}/sounds/${k}`);
    G.toast(`Loaded "${x.name}".`);
  } catch (e) { G.toast('Could not load the set. Check the connection.'); }
}
async function delSet(id) {
  const x = setById(id); if (!x) return; const evs = (G.contests() || []).filter(e => e.soundSet === id);
  if (!confirm(`Delete the saved set "${x.name}"?${evs.length ? ` ${evs.length} event${evs.length > 1 ? 's use' : ' uses'} it and will go back to ${evs.length > 1 ? 'their' : 'its'} competition pack.` : ''} This can’t be undone.`)) return;
  const db = G.db();
  try {
    for (const e of evs) if (G.isStaffOf(e)) await db.set('contests/' + e.id, {soundSet: ''});
    for (const k of (x.slots || SLOTS.map(s => s.k))) await db.del(`soundsets/${id}/sounds/${k}`).catch(() => {});
    await db.del('soundsets/' + id); G.toast(`Deleted "${x.name}".`);
  } catch (e) { G.toast('Could not delete the set. Check the connection.'); }
}
function statusText(s) {
  const d = PAGE.docs[s.k];
  if (!d) return '<span class="pill w">Built-in</span>';
  if (d.kind === 'file') return `<span class="pill">Your clip</span> <span class="sub">${esc(d.name || 'clip')} · ${Number(d.sec || 0).toFixed(2)} s</span>`;
  return `<span class="pill">Designed tone</span> <span class="sub">${(d.notes || []).length} note${(d.notes || []).length === 1 ? '' : 's'} · ${Number(d.sec || 0).toFixed(2)} s</span>`;
}
function statusOnly() { SLOTS.forEach(s => { const el = document.getElementById('sst-' + s.k); if (el) el.innerHTML = statusText(s); }); }
function slotCard(s, ed) {
  const d = PAGE.docs[s.k], open = PAGE.open === s.k, busy = PAGE.busy === s.k;
  return `<div class="card sndslot" id="slot-${s.k}"><div class="row" style="justify-content:space-between;align-items:baseline"><h3 style="margin:0">${esc(s.name)}</h3><span id="sst-${s.k}">${statusText(s)}</span></div>
  <p class="sub">${esc(s.when)}</p>
  <div class="row wrap"><button class="btn sm" data-sd="play" data-k="${s.k}">▶ Play</button>${d ? `<button class="btn sm" data-sd="playbi" data-k="${s.k}">▶ Built-in</button>` : ''}
  ${ed ? `<label class="btn sm">${busy ? 'Working…' : 'Upload clip'}<input type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg" data-sf="${s.k}" hidden ${busy ? 'disabled' : ''}></label>
  <button class="btn sm" data-sd="design" data-k="${s.k}">${open ? 'Close designer' : 'Design a tone'}</button>
  ${d ? `<button class="btn sm warn" data-sd="reset" data-k="${s.k}">Use built-in</button>` : ''}` : ''}</div>
  ${ed && d ? `<label class="f">Loudness</label><div class="row"><input type="range" min="0.3" max="2" step="0.05" value="${Number(d.gain ?? 1)}" data-sx="gain" data-k="${s.k}" class="grow"><span class="sub" id="sg-${s.k}">${Math.round(Number(d.gain ?? 1) * 100)}%</span></div>` : ''}
  ${open ? designer(s) : ''}</div>`;
}

// ---------- tone designer ----------
function noteSelect(f, i) {
  const opts = NOTE_LIST.map(n => `<option value="${n.f}" ${Math.abs(n.f - f) < 0.02 ? 'selected' : ''}>${n.name}</option>`).join('');
  return `<select data-sx="f" data-i="${i}">${isNoteFreq(f) ? '' : `<option value="${f}" selected>${Math.round(f)} Hz</option>`}${opts}</select>`;
}
function roll(notes) {
  // A small piano roll: time across, pitch up.
  const len = Math.max(0.5, notesLength(notes)), W = 600, H = 120;
  const ms = notes.map(n => 69 + 12 * Math.log2(n.f / 440)), ends = notes.map((n, i) => ms[i] + (n.s ? 12 * Math.log2(n.s) : 0)), lo = Math.min(...ms, ...ends, 60) - 2, hi = Math.max(...ms, ...ends, 72) + 2;
  const y = m => H - 6 - (m - lo) / (hi - lo) * (H - 12);
  const grid = Array.from({length: Math.floor(len / 0.25) + 1}, (_, i) => `<line x1="${i * 0.25 / len * W}" y1="0" x2="${i * 0.25 / len * W}" y2="${H}" class="${i % 4 ? 'g' : 'gs'}"/>`).join('');
  const bars = notes.map((n, i) => { const m = ms[i], x = n.t / len * W, w = Math.max(3, n.d / len * W), yy = y(m), y2 = n.s ? y(m + 12 * Math.log2(n.s)) : yy;
    return `<path d="M${x} ${yy} L${x + w} ${y2}" class="nb w-${n.w}" style="stroke-width:${4 + n.v * 18}"/>`; }).join('');
  return `<svg class="sroll" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${grid}${bars}</svg><div class="sub" style="display:flex;justify-content:space-between"><span>0 s</span><span>${len.toFixed(2)} s</span></div>`;
}
function designer(s) {
  const D = PAGE.draft || [], max = s.max;
  return `<div class="designer"><h4 style="margin:12px 0 4px">Tone designer</h4>
  <p class="sub">Each row is one note. Notes with the same start time play together as a chord. ${max < 1 ? `Keep this one under ${max} s.` : ''}</p>
  <div id="sroll-${s.k}">${roll(D)}</div>
  <div class="ntable">${D.map((n, i) => `<div class="nrow">
    <label>Note${noteSelect(n.f, i)}</label>
    <label>Starts at<input type="number" min="0" max="3" step="0.05" value="${n.t}" data-sx="t" data-i="${i}"></label>
    <label>Length<input type="number" min="0.02" max="3" step="0.05" value="${n.d}" data-sx="d" data-i="${i}"></label>
    <label>Tone<select data-sx="w" data-i="${i}">${Object.entries(WAVE_NAMES).map(([k, v]) => `<option value="${k}" ${n.w === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label>Slide<select data-sx="s" data-i="${i}">${n.s && !SLIDES.some(([v]) => v === Number(n.s)) ? `<option value="${n.s}" selected>Custom (×${n.s})</option>` : ''}${SLIDES.map(([v, l]) => `<option value="${v}" ${Number(n.s || 0) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>Loud<input type="range" min="0.02" max="0.5" step="0.02" value="${n.v}" data-sx="v" data-i="${i}"></label>
    <button class="rm" data-sd="nrm" data-i="${i}" title="Remove this note">✕</button></div>`).join('') || '<p class="muted">No notes yet. Add one below or start from a built-in sound.</p>'}</div>
  <div class="row wrap"><button class="btn sm" data-sd="nadd">+ Note</button>
    <span class="row" style="gap:4px"><select id="chroot">${NOTE_LIST.filter(n => n.m >= 57 && n.m <= 84).map(n => `<option value="${n.m}" ${n.m === 69 ? 'selected' : ''}>${n.name}</option>`).join('')}</select><select id="chtype">${Object.keys(CHORDS).map(k => `<option>${k}</option>`).join('')}</select><button class="btn sm" data-sd="chord">+ Chord</button></span>
    <select id="dfrom" data-sx="from"><option value="">Start from…</option>${SLOTS.map(x => `<option value="${x.k}">Built-in: ${esc(x.name)}</option>`).join('')}</select>
    <button class="btn sm" data-sd="nclear">Clear</button></div>
  <div class="row" style="margin-top:10px"><button class="btn" data-sd="dplay">▶ Preview</button><button class="btn pri" data-sd="dsave">Save as ${esc(s.name)}</button><button class="btn" data-sd="design" data-k="${s.k}">Cancel</button></div></div>`;
}
const redrawRoll = () => { const el = document.getElementById('sroll-' + PAGE.open); if (el) el.innerHTML = roll(PAGE.draft || []); };

function edit(t, final) {
  const k = t.dataset.sx;
  if (k === 'share') { if (final) G.db().set('soundsets/' + t.dataset.id, {shareAll: t.checked}).then(() => G.toast(t.checked ? 'Shared: moderators of every competition can now use this set.' : 'Only this competition can use this set now.')).catch(() => G.toast('Could not save. Check the connection.')); return; }
  if (k === 'from') { if (!final || !t.value) return; PAGE.draft = notesToMaps(BUILTIN_NOTES[t.value]); const card = document.getElementById('slot-' + PAGE.open); if (card) card.outerHTML = slotCard(slotOf(PAGE.open), true); G.preview(PAGE.open, toneDoc(PAGE.draft, '')); return; }
  if (k === 'gain') {
    const slot = t.dataset.k, v = Number(t.value), lab = document.getElementById('sg-' + slot); if (lab) lab.textContent = Math.round(v * 100) + '%';
    if (final) { G.db().set(`competitions/${PAGE.compId}/sounds/${slot}`, {gain: v}).then(() => G.preview(slot, {...PAGE.docs[slot], gain: v})).catch(() => G.toast('Could not save. Check the connection.')); }
    return;
  }
  const i = Number(t.dataset.i), n = PAGE.draft?.[i]; if (!n) return;
  n[k] = k === 'w' ? t.value : Number(t.value);
  if (k === 's' && !n.s) delete n.s;
  redrawRoll();
  if (final && (k === 'f' || k === 'w' || k === 's')) G.preview(PAGE.open, toneDoc([n], ''));   // hear a note as you change it
}

async function click(t) {
  const a = t.dataset.sd, k = t.dataset.k, db = G.db();
  if (a === 'cdall') return G.preview('cd', null, {countdown: true, docs: PAGE.docs});
  if (a === 'play') return G.preview(k, PAGE.docs[k] || null);
  if (a === 'playbi') return G.preview(k, null);
  if (a === 'setplay') { try { G.preview('cd', null, {countdown: true, docs: await setSounds(t.dataset.id)}); } catch (e) { G.toast('Could not load that set.'); } return; }
  if (!canEdit()) return;
  if (a === 'setsave') return saveSet();
  if (a === 'setload') return loadSet(t.dataset.id);
  if (a === 'setdel') return delSet(t.dataset.id);
  if (a === 'design') {
    if (PAGE.open === k) { PAGE.open = null; PAGE.draft = null; }
    else { const d = PAGE.docs[k]; PAGE.open = k; PAGE.draft = notesToMaps(d?.kind === 'tone' ? d.notes : BUILTIN_NOTES[k]); }
    PAGE.draw(); document.getElementById('slot-' + k)?.scrollIntoView({block: 'nearest'}); return;
  }
  if (a === 'reset') {
    if (!confirm(`Go back to the built-in "${slotOf(k).name}" sound for every event in this competition?`)) return;
    await db.del(`competitions/${PAGE.compId}/sounds/${k}`).catch(() => G.toast('Could not save. Check the connection.')); return;
  }
  const D = PAGE.draft; if (!D) return;
  if (a === 'nadd') { const last = D[D.length - 1]; D.push(notesToMaps([[last ? last.f : 880, last ? Math.min(3, Math.round((last.t + last.d) * 100) / 100) : 0, 0.2, 0.25, last?.w || 'sine']])[0]); }
  else if (a === 'nrm') D.splice(Number(t.dataset.i), 1);
  else if (a === 'nclear') D.length = 0;
  else if (a === 'chord') { const root = Number($('#chroot').value), shape = CHORDS[$('#chtype').value] || CHORDS.major, at = D.length ? Math.min(3, Math.round(Math.max(...D.map(n => n.t + n.d)) * 100) / 100) : 0;
    shape.forEach(st => D.push(notesToMaps([[midiFreq(root + st), at, 0.5, 0.15, 'triangle']])[0])); }
  else if (a === 'dplay') return G.preview(PAGE.open, toneDoc(D, ''));
  else if (a === 'dsave') {
    if (!D.length) return G.toast('Add at least one note first.');
    const s = slotOf(PAGE.open), len = notesLength(D);
    if (D.length > 16) return G.toast('Use 16 notes or fewer.');
    if (len > s.max + 0.001 && !confirm(`This tone is ${len.toFixed(2)} s long. The "${s.name}" sound should be under ${s.max} s, or it will overlap the next one. Save anyway?`)) return;
    try { await db.set(`competitions/${PAGE.compId}/sounds/${PAGE.open}`, toneDoc(D, G.user()?.uid, PAGE.docs[PAGE.open]?.gain ?? 1), false); }
    catch (e) { return G.toast('Could not save. Check the connection.'); }
    G.toast(`Saved. Every ${PAGE.comp?.name || ''} event now uses this "${s.name}" sound.`); PAGE.open = null; PAGE.draft = null; PAGE.draw(); return;
  }
  else return;
  // Note list changed: redraw just this card.
  const card = document.getElementById('slot-' + PAGE.open); if (card) card.outerHTML = slotCard(slotOf(PAGE.open), true);
}

// ---------- uploads ----------
// The browser decodes the file (MP3, WAV, M4A...), and the clip is trimmed, levelled and saved as a small WAV,
// so every phone can play it, including iPhones that can't play some formats.
async function decode(buf) {
  const AC = window.AudioContext || window.webkitAudioContext; const ctx = new AC();
  try { return await new Promise((res, rej) => { const p = ctx.decodeAudioData(buf, res, rej); if (p?.catch) p.catch(rej); }); }
  finally { try { ctx.close(); } catch (e) {} }
}
async function toRate(ab) {
  const chans = Array.from({length: ab.numberOfChannels}, (_, i) => ab.getChannelData(i));
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (OAC && ab.sampleRate !== RATE) {
    try { const len = Math.ceil(ab.length * RATE / ab.sampleRate), o = new OAC(ab.numberOfChannels, len, RATE), src = o.createBufferSource(); src.buffer = ab; src.connect(o.destination); src.start();
      const r = await o.startRendering(); return Array.from({length: r.numberOfChannels}, (_, i) => r.getChannelData(i)); } catch (e) {}
  }
  return chans.map(c => resample(c, ab.sampleRate, RATE));
}
async function upload(input) {
  const k = input.dataset.sf, f = input.files?.[0], s = slotOf(k); input.value = ''; if (!f || !s || !canEdit()) return;
  if (f.size > 20e6) return G.toast('That file is too big. Use a clip under 20 MB (only the first few seconds are kept anyway).');
  PAGE.busy = k; PAGE.draw();
  try {
    let ab; try { ab = await decode(await f.arrayBuffer()); } catch (e) { throw new Error('This browser couldn’t read that file. Try saving it as MP3 or WAV.'); }
    const shaped = shapeClip(await toRate(ab), RATE, s.max);
    if (!shaped) throw new Error('That clip is silent.');
    const doc = clipDoc(shaped, f.name, G.user()?.uid); doc.gain = PAGE.docs[k]?.gain ?? 1;
    await G.db().set(`competitions/${PAGE.compId}/sounds/${k}`, doc, false);
    G.preview(k, doc);
    G.toast(shaped.cut ? `Saved. The clip was cut to ${s.max} s, the most this sound can use.` : `Saved: ${shaped.sec.toFixed(2)} s after trimming the silence.`);
  } catch (e) { G.toast(e?.message && !/permission|network|unavailable/i.test(e.message) ? e.message : 'Could not save the clip. Check the connection.'); }
  finally { if (PAGE) { PAGE.busy = ''; PAGE.draw(); } }
}
