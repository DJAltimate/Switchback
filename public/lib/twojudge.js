// Pure helpers for two-judge scoring (no browser or Firebase code, so they can be tested in Node).
// A "card" is one judge's record of one run: {uid, seat:'lead'|'second', counts, timedOut, timeMs, confirmed, sig}.
export const cardSig = (buttons, counts = {}, timedOut = false) =>
  buttons.map(b => `${b.id}:${Number(counts[b.id]) || 0}`).join('|') + `|to:${timedOut ? 1 : 0}`;

// Per-line comparison of my card against my partner's.
export function compareCards(buttons, mine = {}, partner = null) {
  const lines = buttons.map(b => {
    const a = Number(mine.counts?.[b.id]) || 0, p = partner ? Number(partner.counts?.[b.id]) || 0 : null;
    return {id: b.id, label: b.label, mine: a, partner: p, match: p === null ? null : a === p};
  });
  const toMine = !!mine.timedOut, toPartner = partner ? !!partner.timedOut : null;
  const allMatch = !!partner && lines.every(l => l.match) && toMine === toPartner;
  return {lines, timedOut: {mine: toMine, partner: toPartner, match: toPartner === null ? null : toMine === toPartner}, allMatch};
}

// The run can be finalized when both seats have a confirmed card, both confirmed the same numbers,
// those numbers are still what each card holds, and the lead judge has stopped the clock.
export function canFinalize(buttons, lead, second) {
  if (!lead || !second || !lead.confirmed || !second.confirmed) return false;
  const a = cardSig(buttons, lead.counts, lead.timedOut), b = cardSig(buttons, second.counts, second.timedOut);
  return a === b && lead.sig === a && second.sig === b && lead.timeMs != null;
}
