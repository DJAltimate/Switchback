// GET /api/crawlagon?link=<share link or code>: reads a course shared from the Crawlagon builder and returns a
// small summary for Switchback: the gate markers (start, numbered, bonus) as placed, and the driving line.
// The builder stores shares at crawlagon-sync.../s/<code> as {code: "z1.<base64url of deflate-raw JSON>"}.
const json = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json'}});
export async function decodeShare(code) {
  const m = /^z1\.(.+)$/.exec(code || ''); if (!m) throw new Error('This share uses a format Switchback doesn’t know yet.');
  const b = m[1].replace(/-/g, '+').replace(/_/g, '/'), bin = Uint8Array.from(atob(b + '==='.slice((b.length + 3) % 4)), c => c.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
}
export function summarize(j) {
  const gates = (j.pieces || []).filter(p => /crawlagon-gate-/.test(p.id) && p.pos).map(p => {
    const t = p.id.replace(/^.*crawlagon-gate-/, '').replace(/-stl$/, ''), num = /number-(\d+)/.exec(t);
    return {kind: num ? 'number' : /bonus/.test(t) ? 'bonus' : /start/.test(t) ? 'start' : /finish/.test(t) ? 'finish' : 'other', label: num ? num[1] : t, x: Math.round(p.pos[0]), y: Math.round(p.pos[1])};
  });
  const dl = (j.dline || []).map(p => [Math.round(p[0]), Math.round(p[1])]), step = Math.max(1, Math.ceil(dl.length / 160)), line = dl.filter((_, i) => i % step === 0);
  const pts = [...gates.map(g => [g.x, g.y]), ...line];
  const counts = {}; gates.forEach(g => { const k = g.kind === 'number' ? g.label : g.kind; counts[k] = (counts[k] || 0) + 1; });
  return {format: j.format, brand: j.brand || '', pieces: (j.pieces || []).length, gates, line, counts,
    bounds: pts.length ? [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))] : [0, 0, 1, 1]};
}
export async function onCrawlagon({request}) {
  const link = new URL(request.url).searchParams.get('link') || '', code = (/\/c\/([\w-]{4,40})/.exec(link) || /^([\w-]{4,40})$/.exec(link.trim()) || [])[1];
  if (!code) return json({error: 'Paste a Crawlagon share link, like https://builder.crawlagon3d.com/c/6KFk08yT'}, 400);
  try {
    const r = await fetch(`https://crawlagon-sync.altimaterc.workers.dev/s/${code}`);
    if (!r.ok) return json({error: r.status === 404 ? 'That course link wasn’t found.' : 'Crawlagon answered ' + r.status}, 502);
    const j = await decodeShare((await r.json()).code);
    if (j.format !== 'crawlagon-course') return json({error: 'That link isn’t a Crawlagon course.'}, 400);
    return json({code, link: `https://builder.crawlagon3d.com/c/${code}`, ...summarize(j)});
  } catch (e) { return json({error: e.message}, 500); }
}
