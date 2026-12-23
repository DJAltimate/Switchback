// Setup's Save bar: stays at the bottom of the screen while there are changes that aren't saved, and asks before leaving.
// Edits wait in Setup when someone leaves anyway, so without this they looked saved when they weren't.
let G = {}, savedT = null;
export function initSetupBar(deps) {
  G = deps;
  // Typing, picking and the add/remove buttons all change the form just before or after these events reach the page.
  for (const ev of ['input', 'change', 'click']) document.addEventListener(ev, () => { if (G.open()) setTimeout(updateSetupBar, 0); });
  addEventListener('beforeunload', e => { if (G.dirty()) { e.preventDefault(); e.returnValue = ''; } });
}
export const setupBarHTML = '<div class="savebar" id="savebar" role="status" hidden><b id="savemsg"></b><button class="btn pri" data-a="savesetup">Save</button></div>';
function show(text, button, bad = false) {
  const el = document.getElementById('savebar'); if (!el) return;
  el.hidden = !text; el.classList.toggle('bad', bad); document.getElementById('savemsg').textContent = text; el.querySelector('button').hidden = !button;
}
export function updateSetupBar() {
  if (!G.open()) return;
  if (G.dirty()) { clearTimeout(savedT); savedT = null; const el = document.getElementById('savebar'); if (!el?.classList.contains('bad') || el.hidden) show('Unsaved changes', true); }
  else if (!savedT) show('', false);
}
export function setupSaved() { clearTimeout(savedT); savedT = setTimeout(() => { savedT = null; updateSetupBar(); }, 2500); show('Saved.', false); }
export function setupSaveFailed(why) { clearTimeout(savedT); savedT = null; show('Could not save: ' + why, true, true); }
// Called when the address changes. False = stay: the address goes back to Setup and the form isn't touched.
export function mayLeaveSetup() {
  if (!G.open() || !G.dirty() || location.hash === G.home()) return true;
  if (confirm('You have unsaved changes in Setup. Leave without saving?\n\nThey\u2019ll still be in Setup if you come back before closing the app.')) return true;
  history.replaceState(null, '', G.home());
  return false;
}
