// Share links: /s/c/{event} and /s/k/{competition}.
// The app's own pages are hash links (#/c/...), which text messages and social apps can't preview. These short
// links answer with a tiny page carrying the event's name, dates, place and banner as link-preview tags, then send
// the person on to the real page. Reads the public event record with the site's web API key (rules allow it).
import {fmtDays} from '../public/lib/regwindow.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const val = v => !v ? undefined : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue : 'integerValue' in v ? Number(v.integerValue)
  : 'arrayValue' in v ? (v.arrayValue.values || []).map(val) : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : undefined;

async function readPublic(env, path) {
  if (!env.FIREBASE_PROJECT_ID) return null;
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${path}${env.FIREBASE_API_KEY ? '?key=' + env.FIREBASE_API_KEY : ''}`);
  if (!r.ok) return null;
  const d = await r.json(); return Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, val(v)]));
}
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };

export async function onShare({request, env}) {
  const url = new URL(request.url), m = /^\/s\/(c|k)\/([\w-]{1,80})\/?$/.exec(url.pathname);
  if (!m) return Response.redirect(url.origin + '/', 302);
  const [, kind, id] = m, dest = `/#/${kind}/${id}`;
  let title = 'Switchback', desc = 'RC crawling contests: registration, live scoring and results.', image = url.origin + '/icon-512.png', big = false;
  try {
    if (kind === 'c') {
      const c = await readPublic(env, 'contests/' + id);
      if (c && c.published) {
        title = c.name || title;
        const days = fmtDays(c) || (c.dates || []).map(d => d?.date).filter(Boolean).join(', ');
        desc = clip([days, c.location].filter(Boolean).join(' · ') + (c.about ? ' — ' + c.about : ''), 200) || desc;
        if (/^https:\/\//.test(c.bannerUrl || '')) { image = c.bannerUrl; big = true; }
      }
    } else {
      const k = await readPublic(env, 'competitions/' + id);
      if (k && k.status !== 'pending') { title = k.name || title; desc = clip([k.where, k.about || 'Events, results and season standings.'].filter(Boolean).join(' — '), 200); }
    }
  } catch (e) {}
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Switchback"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url.origin + url.pathname)}"><meta property="og:image" content="${esc(image)}">
<meta name="twitter:card" content="${big ? 'summary_large_image' : 'summary'}"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(image)}">
<meta http-equiv="refresh" content="0;url=${esc(dest)}"><script>location.replace(${JSON.stringify(dest)})</script></head>
<body style="font-family:system-ui,sans-serif;padding:24px"><p><a href="${esc(dest)}">Open ${esc(title)}</a></p></body></html>`;
  return new Response(html, {headers: {'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300'}});
}
