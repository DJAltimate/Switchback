// The share card of one truck. Pure functions, tested in Node.
// truckCards/{id} is opened only with its link: the id is random and can't be listed (like driverCards). It holds what is
// on the card and nothing else: no pedigree, results, setup log or email. Off until the driver turns it on; adults only.
import {cleanBuild} from './fit.js';

const cut = (s, n) => String(s || '').trim().slice(0, n);
// The document to publish. by = the driver's name as the card shows it, or '' to leave it off.
export function truckDoc({uid, by = '', car}) {
  const d = {uid, name: cut(car?.name, 40) || 'Truck', number: cut(car?.number, 3), model: cut(car?.model, 200), scale: cut(car?.scale, 8), notes: cut(car?.notes, 600), by: cut(by, 60),
    build: ['stock', 'modified'].includes(cleanBuild(car?.build)) ? car.build : '', photo: /^data:image\//.test(car?.photo || '') ? car.photo : ''};
  return Object.fromEntries(Object.entries(d).filter(([, v]) => v));
}
// "Axial SCX24 · 1/24 scale · Modified"
export const truckLine = d => [cut(d?.model, 200), d?.scale && (d.scale === 'Other' ? 'Other scale' : cut(d.scale, 8) + ' scale'), d?.build === 'stock' ? 'Box stock' : d?.build === 'modified' ? 'Modified' : ''].filter(Boolean).join(' \u00b7 ');

// Break the build details into lines no wider than max; width(text) measures. Line breaks the driver typed are kept.
export function wrapLines(text, max, width) {
  const out = [];
  for (const para of String(text || '').trim().split(/\r?\n/)) {
    let line = '';
    for (let word of para.split(/\s+/).filter(Boolean)) {
      if (line && width(line + ' ' + word) <= max) { line += ' ' + word; continue; }
      if (line) out.push(line);
      while (width(word) > max && [...word].length > 1) { const ch = [...word]; let n = ch.length - 1; while (n > 1 && width(ch.slice(0, n).join('')) > max) n--; out.push(ch.slice(0, n).join('')); word = ch.slice(n).join(''); }
      line = word;
    }
    if (line || (out.length && out.at(-1) !== '')) out.push(line);
  }
  while (out.at(-1) === '') out.pop();
  return out;
}
