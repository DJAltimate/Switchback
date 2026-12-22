// Sponsors' product/prize photos: the rules shared by the sponsor's page, the organizer's page and the tests.
import {liveWins, LIVE_BEFORE} from './regwindow.js';
// contests/{cid}/prizePhotos/{pid} = {state: 'waiting' | 'declined', photo, vary, ok, sid, by (uid), at, reason}: a photo a
//   sponsor sent that nobody has approved yet. Only the organizers, moderators with the photo job and that sponsor read it.
// Approving copies it to the public prize as photo, photoBy: 'sponsor' and photoVary, and deletes the waiting copy.

export const VARY = 'Actual prize may vary';
export const varyLine = p => p.photo && p.photoVary ? `<div class="sub">${VARY}</div>` : '';
// Once somebody has won the prize (or tied for it), only an organizer can change its photo.
export const awarded = p => !!p?.winner;
// Sponsors can send or change photos until 24 hours before the first contest day starts (its "Starts each day at", or
// midnight when the daily times are blank). Worked out from liveWins, which the security rules check too. 0 = no dates yet.
export const photoCutoff = c => { const w = liveWins(c); return w ? w[0] + LIVE_BEFORE - 864e5 : 0; };
export const photosClosed = (c, now = Date.now()) => { const t = photoCutoff(c); return !!t && now >= t; };
export const REASONS = ['Blurry or too dark', 'Wrong item', 'People in the picture', 'A code, price, flyer or QR code is showing', 'Not family-friendly'];
// A prize's picture in lists: its photo, or the sponsor's logo, or a plain prize icon.
export const prizeThumb = (p, logo, esc) => p.photo ? `<img class="pzthumb" src="${esc(p.photo)}" alt="">` : logo ? `<img class="pzthumb pzlogo" src="${esc(logo)}" alt="">` : '<span class="pzthumb pzicon" aria-hidden="true"></span>';
// Copies of a prize for another event or a template leave the sponsor's photo behind: they agreed to it for this event.
export function dropSponsorPhoto(p) {
  const {photoBy, photoVary, ...rest} = p;
  return photoBy === 'sponsor' ? {...rest, photo: ''} : rest;
}
// Editing a common prize keeps the approved sponsor photo on each place, unless the prize goes to another sponsor.
export const keepSponsorPhoto = (g, ex) => ex.photoBy === 'sponsor' && !!ex.photo && (ex.sponsorId || '') === (g.sponsorId || '');
// Photos to list for review: the same picture sent for several prizes is one row. Skips a prize that's gone or has
// since been given to another sponsor.
export function groupPhotos(pics, prizes, state = 'waiting') {
  const m = new Map();
  for (const d of pics || []) {
    const p = (prizes || []).find(x => x.id === d.id); if (!p || d.state !== state || d.sid !== p.sponsorId) continue;
    const key = [d.sid, !!d.vary, d.photo].join('|');
    if (!m.has(key)) m.set(key, {photo: d.photo, vary: !!d.vary, sponsor: p.sponsor || '', at: d.at, items: []});
    m.get(key).items.push({d, p});
  }
  return [...m.values()].sort((a, b) => a.at - b.at);
}
