// Small helpers for requests and answers.

export class Refuse extends Error { constructor(status, code, extra) { super(code); this.status = status; this.code = code; this.extra = extra; } }

export function json(data, status = 200, headers = {}) {
  return new Response(typeof data === 'string' ? data : JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'same-origin', ...headers } });
}

// Anything that changes data must come from this site's own pages.
export function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  const ok = origin ? origin === new URL(request.url).origin : request.headers.get('Sec-Fetch-Site') === 'same-origin';
  if (!ok) throw new Refuse(403, 'origin');
}

export async function readBytes(request, max) {
  if (Number(request.headers.get('Content-Length') || 0) > max) throw new Refuse(413, 'too-big');
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { await reader.cancel().catch(() => {}); throw new Refuse(413, 'too-big'); }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of parts) { all.set(part, at); at += part.length; }
  return all;
}

export async function readJson(request, max = 16384) {
  if (!/^application\/json\s*(;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type') || '')) throw new Refuse(415, 'type');
  let data;
  try { data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readBytes(request, max))); } catch (error) { if (error instanceof Refuse) throw error; throw new Refuse(400, 'json'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Refuse(400, 'json');
  return data;
}

export const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
export const sha256 = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
export function sameText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export const plain = (value, max) => (typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, max) : '');
export const siteUrl = (request, env) => (/^https:\/\/[^/\s]+$/.test(env.SITE_URL || '') ? env.SITE_URL : new URL(request.url).origin);
