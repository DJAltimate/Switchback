// Who a prize is credited to: its sponsor (sponsorId, sponsor, sponsorUrl) and any co-sponsors, prize.cosponsors =
// [{id, name, url}] (id '' for a typed name), such as whoever gave the filament for a prize somebody else prints.
// Co-sponsors are credit only: the sponsor is the one who makes the prize, sees it on My sponsor work and gets reminders.
export const MAX_CO = 5;
export const listOf = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
// Everyone credited, sponsor first: [{id, name, url, logo}]. find: id => the sponsor's saved profile, whose name wins.
export function creditsOf(p, find) {
  const all = [{id: p?.sponsorId, name: p?.sponsor, url: p?.sponsorUrl}, ...(p?.cosponsors || [])];
  return all.map(s => { const f = s.id && find?.(s.id); return {id: s.id || '', name: f?.name || s.name || '', url: f?.url || s.url || '', logo: f?.logo || ''}; }).filter(s => s.name);
}
export const creditText = p => listOf(creditsOf(p).map(s => s.name));
// The four fields that say who a prize is from, and whether two prizes are from the same people.
export const sponsorFields = p => ({sponsorId: p?.sponsorId || '', sponsor: p?.sponsor || '', sponsorUrl: p?.sponsorUrl || '', cosponsors: p?.cosponsors?.length ? p.cosponsors : null});
export const sameSponsors = (a, b) => { const k = p => JSON.stringify([p?.sponsorId || p?.sponsor || '', (p?.cosponsors || []).map(s => s.id || s.name)]); return k(a) === k(b); };
