// Everything the site remembers lives in this browser, under one prefix, so several
// demos opened from the same folder never read each other's data.
import { defaultContent, cleanContent } from '../../shared/content.js';

const NS = 'rangehome:';
export const db = {
  get(key, fallback) { try { const v = localStorage.getItem(NS + key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(NS + key, JSON.stringify(value)); return true; } catch { return false; } },
  del(key) { try { localStorage.removeItem(NS + key); } catch { /* nothing to remove */ } },
};

// Content comes from three places, the later one winning:
// 1. what ships with the site, 2. content.json beside index.html (the file the admin
// exports for the shop to upload), 3. a preview saved in this browser by the admin.
// The live site is simpler: its server answers content.json, and the browser keeps no preview of its own.
export async function loadContent(mode) {
  if (mode === 'live') return liveContent();
  let content = defaultContent();
  let source = 'shipped';
  if (mode === 'site' && /^https?:$/.test(location.protocol)) {
    try {
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), 2500);
      const base = document.querySelector('meta[name="site-base"]')?.content || './';
      const answer = await fetch(`${base}content.json`, { cache: 'no-store', signal: stop.signal });
      clearTimeout(timer);
      if (answer.ok) { content = cleanContent(await answer.json()); source = 'file'; }
    } catch { /* no file, or it could not be read: the shipped content shows */ }
  }
  const local = db.get('content', null);
  if (local) { content = cleanContent(local); source = 'browser'; }
  return { content, source };
}

// 'null' means nothing was published yet, so the shipped content is the shop's. When the server cannot be
// reached the pages still show, but nothing can be ordered at a price that may be old.
async function liveContent() {
  for (const wait of [6000, 9000]) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), wait);
    try {
      const answer = await fetch('/content.json', { cache: 'no-cache', signal: stop.signal });
      if (answer.ok) { const data = await answer.json(); return { content: data ? cleanContent(data) : defaultContent(), source: 'server' }; }
    } catch { /* tried once more, then told */ } finally { clearTimeout(timer); }
  }
  return { content: defaultContent(), source: 'failed' };
}
export const newToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function sendOrder(body) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20000);
  try {
    const answer = await fetch('/api/order', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal });
    const data = await answer.json().catch(() => null);
    return data && typeof data === 'object' ? data : { ok: false, error: 'server' };
  } catch { return { ok: false, error: 'network' }; } finally { clearTimeout(timer); }
}

const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newOrderNo() {
  const bytes = new Uint8Array(6);
  (globalThis.crypto || {}).getRandomValues?.(bytes) || bytes.forEach((_, i) => { bytes[i] = Math.floor(Math.random() * 256); });
  return `RH-${[...bytes].map((b) => CODE[b % CODE.length]).join('')}`;
}
