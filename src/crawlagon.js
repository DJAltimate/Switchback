// POST /api/crawlagon with the share link as the body (or GET ?link=<share link or code>): reads a course shared from the Crawlagon builder and returns a
// small summary for Switchback: the gate markers (start, numbered, bonus) as placed, and the driving line.
// The builder stores shares at crawlagon-sync.../s/<code> as {code: "z1.<base64url of deflate-raw JSON>"}.
// A longer link carries the same thing itself, with nothing stored: https://builder.crawlagon3d.com/#course=z1....
// Those run to thousands of characters, which is why the app sends the link as a body.
const MAX_LINK = 60000;
import {bonusSteps} from './coursegates.js';
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
export async function decodeShare(code) {
  const m = /^z1\.(.+)$/.exec(code || ''); if (!m) throw new Error('This share uses a format Switchback doesn’t know yet.');
  const b = m[1].replace(/-/g, '+').replace(/_/g, '/'), bin = Uint8Array.from(atob(b + '==='.slice((b.length + 3) % 4)), c => c.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
}
// Gate markers have two sets of names. The first sets: ...crawlagon-gate-start-stl, -bonus-stl, -number-3-stl (1 to 6 only).
// Since 2026-12-22, "gate markers by Altimate RC": ...gate-markers-by-altimate-rc-gate-s-stl, -gate-01-stl and up, -gate-f-stl,
// -gate-b-stl for bonus, two markers to a gate. A course can mix both sets.
const KINDS = {s: 'start', f: 'finish', b: 'bonus'};
export function gateOf(id) {
  const old = /crawlagon-gate-(?!.*crawlagon-gate-)(.+?)(?:-stl)?$/.exec(id);
  if (old) { const t = old[1], num = /number-(\d+)/.exec(t); return num ? {kind: 'number', label: String(Number(num[1]))} : {kind: /bonus/.test(t) ? 'bonus' : /start/.test(t) ? 'start' : /finish/.test(t) ? 'finish' : 'other', label: t}; }
  const m = /gate-markers-.*-gate-(.+?)(?:-stl)?$/.exec(id); if (!m) return null;
  if (/^\d+$/.test(m[1])) return {kind: 'number', label: String(Number(m[1]))};
  const kind = KINDS[/^(start|finish|bonus|[sfb])(?![a-z])/.exec(m[1])?.[1][0]] || 'other';
  return {kind, label: kind === 'other' ? m[1] : kind};
}
export function summarize(j) {
  const gates = (j.pieces || []).filter(p => p.pos).map(p => ({p, g: gateOf(p.id || '')})).filter(x => x.g).map(({p, g}) => ({...g, x: Math.round(p.pos[0]), y: Math.round(p.pos[1])}));
  const bonus = bonusSteps((j.pieces || []).filter(p => p.pos).map(p => ({...gateOf(p.id || ''), set: /gate-markers-/.test(p.id || '') ? 2 : 1, gid: p.gid || null, x: p.pos[0], y: p.pos[1], z: Number(p.dz) || 0})).filter(m => m.kind), j.dline, j.dforks, j.gateInfo);
  const path = (l, most) => { const p = (l || []).map(q => [Math.round(q[0]), Math.round(q[1])]), step = Math.max(1, Math.ceil(p.length / most)); return p.filter((_, i) => i % step === 0 || i === p.length - 1); };
  // forks = the other way round at each fork; line takes the first way. Firestore refuses a list directly inside a list, so a path is
  // saved flat: x, y, x, y.
  const line = path(j.dline, 160), forks = (j.dforks || []).slice(0, 10).map(f => path(f, 60)).filter(f => f.length > 1);
  const pts = [...gates.map(g => [g.x, g.y]), ...line, ...forks.flat()];
  const counts = {}; gates.forEach(g => { const k = g.kind === 'number' ? g.label : g.kind; counts[k] = (counts[k] || 0) + 1; });
  return {format: j.format, brand: j.brand || '', pieces: (j.pieces || []).length, gates, line: line.flat(), forks: forks.map(f => ({pts: f.flat()})), counts, bonus,
    bounds: pts.length ? [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))] : [0, 0, 1, 1]};
}
export async function onCrawlagon({request}) {
  const link = (request.method === 'POST' ? await request.text() : new URL(request.url).searchParams.get('link') || '').trim();
  if (link.length > MAX_LINK) return json({error: 'That course link is too long. Use the builder’s short share link instead.'}, 400);
  const whole = (/#(?:.*&)?course=(z1\.[\w-]+)/.exec(link) || [])[1], code = whole ? '' : (/\/c\/([\w-]{4,40})/.exec(link) || /^([\w-]{4,40})$/.exec(link) || [])[1];
  if (!whole && !code) return json({error: 'Paste a Crawlagon share link, like https://builder.crawlagon3d.com/c/6KFk08yT'}, 400);
  try {
    let share = whole;
    if (!share) {
      const r = await fetch(`https://crawlagon-sync.altimaterc.workers.dev/s/${code}`);
      if (!r.ok) return json({error: r.status === 404 ? 'That course link wasn’t found.' : 'Crawlagon answered ' + r.status}, 502);
      share = (await r.json()).code;
    }
    const j = await decodeShare(share).catch(e => { if (whole) throw new Error('That course link looks cut short. Copy it again from the builder.'); throw e; });
    if (j.format !== 'crawlagon-course') return json({error: 'That link isn’t a Crawlagon course.'}, 400);
    return json({code, link: 'https://builder.crawlagon3d.com/' + (whole ? '#course=' + whole : 'c/' + code), ...summarize(j)});
  } catch (e) { return json({error: e.message}, 500); }
}
