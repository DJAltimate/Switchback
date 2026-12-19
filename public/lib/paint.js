// Updates a part of the page to match new HTML by changing only what differs, instead of replacing it wholesale
// with innerHTML. Buttons, inputs and sections that didn't change stay the same elements, so a live update no
// longer cancels a tap in progress, drops focus, scrolls the page, or closes a section someone opened.
import morphdom from './morphdom.js';

const typing = el => el === document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);

// Things to redo on the patched part after every paint (e.g. hiding controls a person isn't allowed to use).
// Needed because a patch that only changes attributes doesn't count as a page change for a MutationObserver
// watching for added or removed elements.
const after = new Set();
export const afterPaint = fn => { after.add(fn); return () => after.delete(fn); };

export function paint(el, html) {
  if (!el) return;
  const to = el.cloneNode(false); to.innerHTML = html;
  morphdom(el, to, {
    childrenOnly: true,
    onBeforeElUpdated(from, next) {
      if (from.isEqualNode(next)) return false;   // nothing changed: leave it (and everything inside) alone
      if (typing(from)) return false;             // never touch a field someone is typing in
      // Sections the person opened or closed stay that way while the page updates around them.
      if (from.tagName === 'DETAILS') next.open = from.open;
      return true;
    }
  });
  after.forEach(fn => { try { fn(el); } catch (e) { console.warn(e); } });
}
