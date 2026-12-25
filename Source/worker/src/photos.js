// Photos the owner uploads. The bytes are checked, kept in KV and served from the edge cache.
import { json, readBytes, randomHex, Refuse } from './http.js';

const MAX = 1000000;
const starts = (bytes, sign, at = 0) => sign.every((b, i) => bytes[at + i] === b);
export function photoType(bytes) {
  if (bytes.length < 16) return '';
  if (starts(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (starts(bytes, [0x52, 0x49, 0x46, 0x46]) && starts(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  return '';
}

export async function savePhoto(request, env) {
  const declared = (request.headers.get('Content-Type') || '').toLowerCase();
  if (!['image/webp', 'image/jpeg', 'image/png'].includes(declared)) throw new Refuse(415, 'type');
  const bytes = await readBytes(request, MAX);
  if (photoType(bytes) !== declared) throw new Refuse(415, 'type');
  const id = randomHex(16);
  await env.PHOTOS.put(`photo:${id}`, bytes, { metadata: { type: declared } });
  return json({ ok: true, img: `api/photo/${id}` }, 201);
}

export async function getPhoto(request, env, ctx, id) {
  const cache = caches.default;
  const key = new Request(`${new URL(request.url).origin}/api/photo/${id}`);
  const hit = await cache.match(key);
  if (hit) return hit;
  const { value, metadata } = await env.PHOTOS.getWithMetadata(`photo:${id}`, 'arrayBuffer');
  if (!value) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const answer = new Response(value, { headers: { 'Content-Type': metadata?.type || 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } });
  ctx.waitUntil(cache.put(key, answer.clone()));
  return answer;
}
