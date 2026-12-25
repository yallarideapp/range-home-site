// Alerts on the owner's phone or computer, also while the admin panel is closed (Web Push).
// Each message is encrypted for one device (RFC 8291) and signed with the site's own key (RFC 8292),
// so the push services of Google, Apple, Mozilla and Microsoft carry it without reading it.
import { Refuse, iso, json, limit, line, readJson, sha256 } from './kit.js';

// Sealing one message costs about 0.7 ms of processing. Five leave room inside the free plan's 10 ms
// for the order itself.
const MAX_DEVICES = 5;
const text = (s) => new TextEncoder().encode(s);
export const toB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
export const fromB64 = (s) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const join = (...parts) => { const all = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0)); let at = 0; for (const p of parts) { all.set(new Uint8Array(p), at); at += p.byteLength; } return all; };
const EC = { name: 'ECDH', namedCurve: 'P-256' };
const SIGN = { name: 'ECDSA', namedCurve: 'P-256' };

async function hkdf(salt, secret, info, bytes) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}
// `fixed` holds the salt and the pair of the published example, for the tests only.
export async function seal(message, p256dh, auth, fixed = {}) {
  const theirs = fromB64(p256dh);
  const pair = fixed.pair || await crypto.subtle.generateKey(EC, true, ['deriveBits']);
  const salt = fixed.salt || crypto.getRandomValues(new Uint8Array(16));
  const mine = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, EC, false, []) }, pair.privateKey, 256);
  const secret = await hkdf(fromB64(auth), shared, join(text('WebPush: info\0'), theirs, mine), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, secret, text('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const nonce = await hkdf(salt, secret, text('Content-Encoding: nonce\0'), 12);
  const locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, join(text(message), Uint8Array.of(2)));
  return join(salt, Uint8Array.of(0, 0, 16, 0, mine.length), mine, locked); // record size 4096
}

async function keys(env) {
  const saved = () => env.DB.prepare('SELECT public_key, private_key FROM push_keys WHERE id = 1').first();
  const have = await saved();
  if (have) return have;
  const pair = await crypto.subtle.generateKey(SIGN, true, ['sign', 'verify']);
  const open = toB64(await crypto.subtle.exportKey('raw', pair.publicKey));
  await env.DB.prepare('INSERT INTO push_keys (id, public_key, private_key) VALUES (1, ?, ?) ON CONFLICT (id) DO NOTHING').bind(open, JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey))).run();
  return saved(); // two first visits at once both read the pair that was kept
}
async function pass(signer, publicKey, audience, contact) {
  const part = (o) => toB64(text(JSON.stringify(o)));
  const head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact })}`;
  const sign = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, text(head));
  return `vapid t=${head}.${toB64(sign)}, k=${publicKey}`;
}

// A message goes only to the browsers' own push services, never to an address someone made up.
const SERVICES = ['fcm.googleapis.com', 'jmt17.google.com', '.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'];
function allowed(env, value) {
  let u; try { u = new URL(value); } catch { return false; }
  if (/^http:\/\/127\.0\.0\.1:\d+$/.test(env.PUSH_URL || '') && u.origin === env.PUSH_URL) return true;
  return u.protocol === 'https:' && !u.port && !u.username && !u.password && SERVICES.some((s) => (s[0] === '.' ? u.hostname.endsWith(s) : u.hostname === s));
}
async function deliver(env, message, devices, contact) {
  if (!devices.length) return [];
  const { public_key: open, private_key: hidden } = await keys(env);
  const signer = await crypto.subtle.importKey('jwk', JSON.parse(hidden), SIGN, false, ['sign']);
  const passes = {};
  const results = await Promise.all(devices.map(async (d) => {
    try {
      if (!allowed(env, d.endpoint)) return 'refused';
      const { origin } = new URL(d.endpoint);
      passes[origin] ||= pass(signer, open, origin, contact);
      const answer = await fetch(d.endpoint, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(6000), headers: { authorization: await passes[origin], 'content-type': 'application/octet-stream', 'content-encoding': 'aes128gcm', ttl: '86400', urgency: 'high' }, body: await seal(JSON.stringify(message(d.lang)), d.p256dh, d.auth) });
      await answer.body?.cancel();
      if (answer.ok) return 'ok';
      if (answer.status === 404 || answer.status === 410) return 'gone';
      return answer.status === 429 || answer.status >= 500 ? 'down' : 'refused';
    } catch { return 'down'; }
  }));
  // A device that removed the app or blocked the alerts is forgotten.
  await env.DB.batch(devices.map((d, i) => (results[i] === 'gone' ? env.DB.prepare('DELETE FROM push_devices WHERE id = ?').bind(d.id) : env.DB.prepare('UPDATE push_devices SET last_at = ?, last_result = ? WHERE id = ?').bind(iso(), results[i], d.id))));
  return results;
}
const all = async (env) => (await env.DB.prepare('SELECT * FROM push_devices ORDER BY created_at, id').all()).results;
export async function pushAll(env, message, contact) { return deliver(env, message, await all(env), contact); }

// The list shows names and dates. The address of a device and its keys stay on the server.
const open = async (env, extra = {}) => json({ ok: true, ...extra, push: { key: (await keys(env)).public_key, devices: (await all(env)).map((d) => ({ id: d.id, label: d.label, at: d.created_at, lastAt: d.last_at, lastResult: d.last_result })) } });
const idOf = async (endpoint) => (await sha256(endpoint)).slice(0, 32);

export async function pushRoutes(name, request, env) {
  const call = `${request.method} ${name}`;
  if (call === 'GET ') return open(env);
  const body = await readJson(request);
  await limit(env, 'push:admin', 60, 600);
  const id = typeof body.id === 'string' && /^[a-f0-9]{32}$/.test(body.id) ? body.id : '';
  if (call === 'POST ') {
    const { endpoint, p256dh, auth } = body;
    if (typeof endpoint !== 'string' || endpoint.length > 1500 || !allowed(env, endpoint)) throw new Refuse(400, 'push-service');
    if (typeof p256dh !== 'string' || !/^B[\w-]{86}$/.test(p256dh) || typeof auth !== 'string' || !/^[\w-]{22}$/.test(auth)) throw new Refuse(400, 'push-service');
    try { await crypto.subtle.importKey('raw', fromB64(p256dh), EC, false, []); } catch { throw new Refuse(400, 'push-service'); }
    const mine = await idOf(endpoint);
    const kept = await env.DB.prepare(`INSERT INTO push_devices (id, endpoint, p256dh, auth, label, lang, created_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
      WHERE EXISTS (SELECT 1 FROM push_devices WHERE id = ?1) OR (SELECT COUNT(*) FROM push_devices WHERE id <> ?8) < ${MAX_DEVICES}
      ON CONFLICT (id) DO UPDATE SET p256dh = ?3, auth = ?4, label = ?5, lang = ?6 RETURNING id`).bind(mine, endpoint, p256dh, auth, line(body.label, 40), body.lang === 'en' ? 'en' : 'ar', iso(), id).first();
    if (!kept) throw new Refuse(409, 'push-full');
    // The browser gave this device a new address: the old one leaves the list.
    if (id && id !== mine) await env.DB.prepare('DELETE FROM push_devices WHERE id = ?').bind(id).run();
    return open(env, { id: mine });
  }
  if (call === 'DELETE ') { await env.DB.prepare('DELETE FROM push_devices WHERE id = ?').bind(id).run(); return open(env); }
  if (call === 'POST test') {
    const device = await env.DB.prepare('SELECT * FROM push_devices WHERE id = ?').bind(id).first();
    if (!device) throw new Refuse(404, 'push-gone');
    const [result] = await deliver(env, (lang) => (lang === 'en' ? { title: 'Test alert', body: 'New orders will arrive here.', tag: 'test' } : { title: 'تنبيه تجربة', body: 'ستصل الطلبات الجديدة إلى هنا.', tag: 'test' }), [device], new URL(request.url).origin);
    if (result !== 'ok') throw new Refuse(result === 'down' ? 502 : 400, `push-${result}`);
    return open(env);
  }
  throw new Refuse(404, 'not-found');
}
