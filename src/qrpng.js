// GET /api/qr.png?d=<text>: a QR code as a PNG image (for emails, where SVG doesn't show). Only for links to this site.
import {qrMatrix} from '../public/lib/qr.js';
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (const x of b) c = CRC[(c ^ x) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const u32 = n => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
function chunk(type, data) { const t = [...type].map(c => c.charCodeAt(0)), body = new Uint8Array([...t, ...data]); return [...u32(data.length), ...body, ...u32(crc32(body))]; }
export async function qrPNG(text, scale = 8, quiet = 4) {
  const M = qrMatrix(text, 'M'), n = (M.length + quiet * 2) * scale, rows = new Uint8Array(n * (n + 1));
  for (let y = 0; y < n; y++) { rows[y * (n + 1)] = 0; for (let x = 0; x < n; x++) { const my = Math.floor(y / scale) - quiet, mx = Math.floor(x / scale) - quiet; rows[y * (n + 1) + 1 + x] = M[my]?.[mx] ? 0 : 255; } }
  const z = new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  return new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...chunk('IHDR', [...u32(n), ...u32(n), 8, 0, 0, 0, 0]), ...chunk('IDAT', [...z]), ...chunk('IEND', [])]);
}
export async function onQR({request}) {
  const url = new URL(request.url), d = url.searchParams.get('d') || '';
  if (!d.startsWith(url.origin + '/') || d.length > 300) return new Response('Only links to this site', {status: 400});
  return new Response(await qrPNG(d), {headers: {'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable'}});
}
