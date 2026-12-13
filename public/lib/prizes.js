// Prize matching: who wins each class place once staff mark a class's results final.
// rows come from rankClass (lowest total, then faster time; equal total and time share a rank).
// skip = score ids of winners who gave up their place (didn't claim it): everyone below moves up one spot.
// A true tie (same total and time) across a prize place can't be settled by the rulesheet, so those places come
// back as {tie: [...]} for staff to choose.
export const PLACES = [1, 2, 3];
export const KINDS = [['trophy', 'Trophy'], ['product', 'Product'], ['giftcard', 'Gift card'], ['egift', 'E-gift card'], ['swag', 'Swag'], ['other', 'Other']];
export const kindName = k => (KINDS.find(x => x[0] === k) || KINDS[5])[1];

export function placeWinners(rows, skip = []) {
  const left = (rows || []).filter(r => r.status === 'final' && !skip.includes(r.id));
  const out = {}; let place = 1, i = 0;
  while (i < left.length && place <= PLACES.length) {
    const g = [left[i]];
    while (i + g.length < left.length && left[i + g.length].total === left[i].total && (left[i + g.length].timeMs ?? null) === (left[i].timeMs ?? null)) g.push(left[i + g.length]);
    for (let k = 0; k < g.length && place + k <= PLACES.length; k++) out[place + k] = g.length === 1 ? {row: g[0]} : {tie: g};
    place += g.length; i += g.length;
  }
  return out;
}

// What each prize's winner should be after matching. Prizes set by hand keep their winner.
// Returns [{id, winner|null}] for prizes whose winner changes.
export function matchPrizes(prizes, classId, rows, skip, runs = [], at = Date.now()) {
  const w = placeWinners(rows, skip), uidOf = id => runs.find(r => r.id === id)?.uid || '', changes = [];
  for (const p of prizes || []) {
    const a = p.award || {};
    if (a.type !== 'place' || a.classId !== classId || p.winner?.source === 'manual') continue;
    const hit = w[a.place], row = hit?.row || null;
    const next = row ? {scoreId: row.id, uid: uidOf(row.id), display: row.display || '', carNumber: row.carNumber || '', source: 'auto', at}
      : hit?.tie ? {tie: hit.tie.map(r => ({scoreId: r.id, display: r.display || ''})), source: 'auto', at} : null;
    const same = (p.winner?.scoreId || null) === (next?.scoreId || null) && !!p.winner?.tie === !!next?.tie;
    if (!same) changes.push({id: p.id, winner: next});
  }
  return changes;
}

export const HANDOFF = [['pending', 'Not handed out'], ['picked', 'Picked up'], ['owed', 'Owed (winner left)'], ['ship', 'To ship'], ['shipped', 'Shipped']];
