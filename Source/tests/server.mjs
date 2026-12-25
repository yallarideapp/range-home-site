// Runs the real Worker on this machine with a throwaway database and checks it the way a careful attacker and
// a busy evening would. Nothing here touches a Cloudflare account.
//   npm run test:server      (builds first; needs ports 8788 and 8799 free)
import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from 'node:crypto';
import { spawn, execFile, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, existsSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
// This shop's own part: a good order, what must be refused, a change visitors must see.
import { shop } from './shop.mjs';
import { shopperTests } from './shoppers.mjs';
import { attackTests } from './attacks.mjs';

const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const name of ['.dev.vars', '.env']) if (existsSync(path.join(source, name))) throw new Error(`Remove ${name} first: these checks must never meet real keys.`);
const BASE = 'http://localhost:8788';
const CODE = 'test-setup-code-0001';
const BOT = '123456789:TESTtokenTESTtokenTESTtokenTESTtoken';
const state = mkdtempSync(path.join(tmpdir(), 'live-check-'));
// A still copy of the built site: a folder that syncs or rebuilds would restart the server midway.
cpSync(path.join(source, 'dist-live'), path.join(state, 'dist'), { recursive: true });
const wrangler = path.join(source, 'node_modules/.bin/wrangler');
const quiet = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', NO_COLOR: '1' };

// ---- stand-ins for Telegram, the browsers' alert services and Resend ----
const got = { telegram: [], push: [], mail: [], mode: 'ok' };
const fake = createServer((req, res) => {
  const parts = []; req.on('data', (d) => parts.push(d)); req.on('end', () => {
    const raw = Buffer.concat(parts); const say = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (got.mode === 'hang') return;
    if (req.url.startsWith('/push')) { if (got.mode === 'gone') { res.writeHead(410); res.end(); return; } got.push.push({ headers: req.headers, raw }); res.writeHead(201); res.end(); return; }
    if (req.url === '/domains') { if (String(req.headers.authorization).startsWith('Bearer re_full')) say(200, { data: [{ name: 'shop.example', status: 'verified' }] }); else say(400, { name: 'validation_error', message: 'provider words' }); return; }
    if (req.url === '/emails') { got.mail.push(JSON.parse(raw)); say(200, { id: 'x' }); return; }
    const [, token, method] = req.url.match(/^\/bot([^/]+)\/(\w+)$/) || [];
    if (got.mode === 'down') { say(500, { ok: false, description: `secret ${token}` }); return; }
    if (token !== BOT) { say(401, { ok: false }); return; }
    if (method === 'getMe') say(200, { ok: true, result: { is_bot: true, username: 'shop_test_bot' } });
    else if (method === 'getChat') { if (JSON.parse(raw).chat_id === '55501') say(200, { ok: true, result: { id: 55501 } }); else say(400, { ok: false }); } else if (method === 'getUpdates') say(200, { ok: true, result: [{ message: { chat: { id: 55501, type: 'private', first_name: '<b>Owner</b>' } } }] });
    else { got.telegram.push(JSON.parse(raw)); say(200, { ok: true, result: {} }); }
  });
});

let passed = 0;
const failures = [];
async function test(name, run) { try { await run(); passed += 1; console.log(`  ok  ${name}`); } catch (error) { failures.push(name); console.log(`FAIL  ${name}\n      ${String(error.message).split('\n').slice(0, 4).join('\n      ')}`); } }
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
let cookie = '';
async function call(method, url, { body, type = 'application/json', origin = BASE, jar = cookie, headers = {}, raw = false } = {}) {
  const h = { ...headers };
  if (origin) h.Origin = origin;
  if (jar) h.Cookie = jar;
  if (body !== undefined && type) h['Content-Type'] = type;
  const answer = await fetch(BASE + url, { method, headers: h, body: body === undefined ? undefined : raw ? body : JSON.stringify(body), redirect: 'manual' });
  const text = await answer.text();
  let data = null; try { data = JSON.parse(text); } catch { /* a page or a script */ }
  return { status: answer.status, headers: answer.headers, text, data, set: answer.headers.get('set-cookie') || '' };
}
const sql = async (command) => JSON.parse((await promisify(execFile)(wrangler, ['d1', 'execute', 'DB', '--local', '--persist-to', state, '--json', '--command', command], { cwd: source, env: quiet, encoding: 'utf8' })).stdout)[0].results;
const refused = (r, status, error) => { assert.equal(r.status, status, r.text.slice(0, 200)); assert.equal(r.data?.error, error); };
const token = () => randomBytes(16).toString('hex');
let live = shop.shipped;
const good = (change = {}) => ({ token: token(), lang: 'ar', consent: true, website: '', ...shop.order(live), ...change });
const order = (body, options) => call('POST', '/api/order', { body, jar: '', ...options });
const clear = () => sql('DELETE FROM attempts');
const visitors = async () => shop.read((await call('GET', shop.contentPath, { jar: '' })).text);
async function publish(change) {
  const now = await call('GET', '/api/admin/content'); const content = now.data.content || structuredClone(shop.shipped); change(content);
  const r = await call('POST', '/api/admin/content', { body: { version: now.data.version, content } });
  if (r.status === 200) live = r.data.content;
  return r;
}
const HIDE = shop.customer; // words of the customer that no alert may carry

execFileSync(wrangler, ['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', state], { cwd: source, env: quiet, stdio: 'ignore' });
await new Promise((r) => { fake.listen(8799, '127.0.0.1', r); });
const server = spawn(wrangler, ['dev', '--port', '8788', '--persist-to', state, '--assets', path.join(state, 'dist'), '--var', `SETUP_CODE:${CODE}`, '--var', 'TELEGRAM_API:http://127.0.0.1:8799', '--var', 'PUSH_URL:http://127.0.0.1:8799', '--var', 'RESEND_URL:http://127.0.0.1:8799', '--var', 'SITE_URL:http://127.0.0.1:8788'], { cwd: source, env: quiet, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; server.stdout.on('data', (d) => { log += d; }); server.stderr.on('data', (d) => { log += d; });

try {
  for (let i = 0; ; i += 1) { try { if ((await fetch(`${BASE}/robots.txt`)).ok) break; } catch { /* starting */ } if (i > 60) throw new Error(`The local server did not start:\n${log.slice(-1500)}`); await wait(500); }

  console.log('\nThe site and the admin sign-in');
  await test('the pages, the app files and the headers are in place', async () => {
    for (const u of ['/', shop.adminPath, '/admin.webmanifest', '/admin-sw.js', '/admin-offline', '/live-panel.js', '/live-panel.css', '/assets/' + shop.icon]) assert.equal((await call('GET', u)).status, 200, u);
    const card = (await call('GET', '/admin.webmanifest')).data; assert.equal(card.scope, '/admin'); assert.equal(card.start_url, shop.adminPath);
    for (const i of card.icons) assert.equal((await call('GET', i.src)).status, 200, i.src);
    const page = await call('GET', shop.adminPath); assert.match(page.headers.get('content-security-policy'), /worker-src 'self'/); assert.match(page.headers.get('x-robots-tag'), /noindex/); assert.ok(page.text.includes('/admin.webmanifest') && page.text.includes('/live-panel.js'));
    const sw = (await call('GET', '/admin-sw.js')).text; assert.ok(!/__[A-Z]+__/.test(sw)); assert.ok((await call('GET', '/live-panel.js')).text.startsWith('window.LIVE_SITE = true;'));
    const lost = await call('GET', '/no/such/page'); assert.equal(lost.status, 404); assert.ok(lost.text.includes('Page not found'));
  });
  await test('before the first publish visitors are told to use what the site shipped with', async () => { assert.equal(await visitors(), null); });
  await test('without a session every admin call is refused', async () => {
    for (const [m, u] of [['GET', '/content'], ['POST', '/content'], ['POST', '/photo'], ['GET', '/orders'], ['PATCH', `/orders/${shop.prefix}-1001`], ['DELETE', `/orders/${shop.prefix}-1001`], ['POST', '/password'], ['GET', '/telegram'], ['POST', '/telegram'], ['DELETE', '/telegram'], ['POST', '/telegram/test'], ['POST', '/telegram/chats'], ['GET', '/push'], ['POST', '/push'], ['DELETE', '/push'], ['POST', '/push/test'], ['GET', '/mail'], ['POST', '/mail'], ['DELETE', '/mail'], ['POST', '/mail/test'], ['GET', '/customers'], ['DELETE', '/customer']]) refused(await call(m, `/api/admin${u}`, { body: m === 'GET' ? undefined : {} }), 401, 'signed-out');
  });
  await test('setup needs the code, a long password and this site, and makes one admin', async () => {
    refused(await call('POST', '/api/admin/setup', { body: { code: CODE, password: 'long enough password' }, origin: 'https://evil.example' }), 403, 'origin');
    refused(await call('POST', '/api/admin/setup', { body: { code: 'wrong', password: 'long enough password' } }), 403, 'bad-code');
    refused(await call('POST', '/api/admin/setup', { body: { code: CODE, password: 'short9999' } }), 400, 'password-short');
    const both = await Promise.all([1, 2].map((n) => call('POST', '/api/admin/setup', { body: { code: CODE, password: `first password ${n}` } })));
    assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
    const won = both.findIndex((r) => r.status === 201); const { set } = both[won];
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/api/admin', 'Max-Age=43200']) assert.ok(set.includes(part), part);
    cookie = set.split(';')[0]; const old = cookie;
    const changed = await call('POST', '/api/admin/password', { body: { current: `first password ${won + 1}`, next: 'shop password 1' } });
    assert.equal(changed.status, 200); cookie = changed.set.split(';')[0];
    refused(await call('GET', '/api/admin/content', { jar: old }), 401, 'signed-out'); assert.equal((await call('GET', '/api/admin/content')).status, 200);
    const all = JSON.stringify([await sql('SELECT * FROM admin'), await sql('SELECT * FROM sessions'), await sql('SELECT * FROM attempts')]);
    for (const word of ['shop password 1', cookie.split('=')[1], '127.0.0.1', '::1']) assert.ok(!all.includes(word), word);
  });
  await test('"keep me signed in" lasts 30 days, and wrong passwords lock the door', async () => {
    const kept = await call('POST', '/api/admin/login', { body: { password: 'shop password 1', keep: true }, jar: '' }); assert.equal(kept.status, 200); assert.ok(kept.set.includes('Max-Age=2592000')); cookie = kept.set.split(';')[0];
    for (let i = 0; i < 5; i += 1) refused(await call('POST', '/api/admin/login', { body: { password: `wrong ${i} password` }, jar: '' }), 403, 'bad-password');
    refused(await call('POST', '/api/admin/login', { body: { password: 'shop password 1' }, jar: '' }), 429, 'locked'); await clear();
  });
  await test('refused admin sign-ins reach the log, without the password that was tried', async () => {
    await wait(400);
    assert.match(log, /admin sign-in refused: wrong password/); assert.match(log, /limit reached login/);
    for (const word of ['wrong 0 password', 'shop password 1', CODE]) assert.ok(!log.includes(word), word);
  });
  await test('every page tells the browser to stay on https', async () => {
    for (const address of ['/', '/admin']) assert.equal((await fetch(BASE + address)).headers.get('strict-transport-security'), 'max-age=31536000', address);
  });
  await test('the value that hides visitor addresses is random, never a fixed word', async () => {
    // A database where that value is missing, as after a restore that skipped it.
    const kept = new Map(); let made = 0;
    const DB = { prepare: (text) => ({ bind(...values) { this.values = values; return this; }, async first() { return kept.get('ip-salt') ?? null; }, async run() { if (/INSERT INTO meta/.test(text) && !kept.has('ip-salt')) { kept.set('ip-salt', this.values[0]); made += 1; } return {}; } }) };
    const request = new Request('https://shop.example/', { headers: { 'CF-Connecting-IP': '203.0.113.9' } });
    // The file is read the way the server reads it (as a module), from a copy made beside the test database.
    const copy = path.join(state, 'limits.mjs'); execFileSync(path.join(source, 'node_modules/.bin/esbuild'), [path.join(source, 'worker/src/limits.js'), '--bundle', '--format=esm', '--log-level=error', `--outfile=${copy}`]);
    const first = await import(`${copy}?proof=1`); const again = await import(`${copy}?proof=2`);
    const a = await first.visitor(request, { DB }); const b = await again.visitor(request, { DB });
    assert.match(kept.get('ip-salt') || '', /^[a-f0-9]{32}$/); assert.equal(made, 1); assert.equal(a, b);
    const fixed = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('salt|203.0.113.9')))].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
    assert.notEqual(a, fixed);
  });

  console.log('\nPublishing');
  await test('a change reaches visitors, and what they must not see stays private', async () => {
    const r = await publish((c) => shop.change(c)); assert.equal(r.status, 200, r.text.slice(0, 200));
    const seen = await call('GET', shop.contentPath, { jar: '' }); shop.changed(shop.read(seen.text), seen.text, assert);
    assert.equal((await call('GET', shop.contentPath, { headers: { 'If-None-Match': seen.headers.get('etag') } })).status, 304);
  });
  await test('two publishes at once: one wins, the other is told', async () => {
    const now = (await call('GET', '/api/admin/content')).data;
    const both = await Promise.all([1, 2, 3].map(() => call('POST', '/api/admin/content', { body: { version: now.version, content: now.content } })));
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409, 409]);
  });
  await test('junk, photos inside the content and a foreign page are refused', async () => {
    const { data } = await call('GET', '/api/admin/content');
    assert.equal((await call('POST', '/api/admin/content', { body: { version: data.version, content: shop.junk } })).status, 400);
    refused(await call('POST', '/api/admin/content', { body: { version: 'x', content: data.content } }), 400, 'version');
    const inline = structuredClone(data.content); shop.photo(inline, 'data:image/webp;base64,AAAA');
    refused(await call('POST', '/api/admin/content', { body: { version: data.version, content: inline } }), 400, 'photo-inline');
    refused(await call('POST', '/api/admin/content', { body: { version: data.version, content: data.content }, origin: 'https://evil.example' }), 403, 'origin');
  });
  await test('a photo is checked, kept, served and survives a publish; a script named as one is refused', async () => {
    const webp = new Uint8Array(400); webp.set([0x52, 0x49, 0x46, 0x46, 0x88, 1, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    const up = await call('POST', '/api/admin/photo', { body: webp, raw: true, type: 'image/webp' }); assert.equal(up.status, 201);
    const seen = await fetch(`${BASE}/${up.data.img}`); assert.equal(seen.headers.get('content-type'), 'image/webp'); assert.equal((await seen.arrayBuffer()).byteLength, 400);
    const r = await publish((c) => shop.photo(c, up.data.img)); assert.equal(r.status, 200, r.text.slice(0, 200)); assert.ok((await call('GET', shop.contentPath)).text.includes(up.data.img));
    refused(await call('POST', '/api/admin/photo', { body: '<script>alert(1)</script>'.padEnd(64), raw: true, type: 'image/webp' }), 415, 'type');
    refused(await call('POST', '/api/admin/photo', { body: new Uint8Array(1100000), raw: true, type: 'image/webp' }), 413, 'too-big');
  });

  console.log('\nTelegram, phone alerts and email (stand-ins on this machine)');
  await test('the bot token never comes back and wrong ones are refused', async () => {
    refused(await call('POST', '/api/admin/telegram', { body: { revision: '', token: 'nonsense', chat: '55501', enabled: true } }), 400, 'bad-token');
    refused(await call('POST', '/api/admin/telegram', { body: { revision: '', token: BOT, chat: '99999', enabled: true } }), 502, 'bad-chat');
    assert.equal((await call('POST', '/api/admin/telegram/chats', { body: { token: BOT } })).data.chats[0].id, '55501');
    const saved = await call('POST', '/api/admin/telegram', { body: { revision: '', token: BOT, chat: '55501', enabled: true } }); assert.equal(saved.status, 200, saved.text);
    assert.equal((await call('POST', '/api/admin/telegram/test', { body: {} })).status, 200); assert.ok(got.telegram.pop().text.includes(shop.ar));
    for (const u of ['/api/admin/telegram', shop.contentPath, '/api/admin/content']) assert.ok(!(await call('GET', u)).text.includes('TESTtoken'), u);
  });
  const phone = createECDH('prime256v1'); phone.generateKeys(); const secret = randomBytes(16);
  const device = { endpoint: 'http://127.0.0.1:8799/push/one', p256dh: phone.getPublicKey('base64url'), auth: secret.toString('base64url'), label: 'Test phone', lang: 'ar' };
  const open = ({ raw }) => { // opens a sealed message the way the phone does (RFC 8291)
    const salt = raw.subarray(0, 16); const theirs = raw.subarray(21, 86); const mine = phone.getPublicKey();
    const ikm = Buffer.from(hkdfSync('sha256', phone.computeSecret(theirs), secret, Buffer.concat([Buffer.from('WebPush: info\0'), mine, theirs]), 32));
    const key = Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: aes128gcm\0', 16)); const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: nonce\0', 12));
    const d = createDecipheriv('aes-128-gcm', key, nonce); d.setAuthTag(raw.subarray(-16)); const text = Buffer.concat([d.update(raw.subarray(86, -16)), d.final()]); return JSON.parse(text.subarray(0, text.lastIndexOf(2)).toString());
  };
  let key = '';
  await test('a phone joins, made-up addresses are refused, and a test reaches it sealed and signed', async () => {
    key = (await call('GET', '/api/admin/push')).data.push.key; assert.equal(Buffer.from(key, 'base64url').length, 65); assert.equal((await call('GET', '/api/admin/push')).data.push.key, key);
    refused(await call('POST', '/api/admin/push', { body: { ...device, endpoint: 'https://evil.example/push' } }), 400, 'push-service');
    const joined = await call('POST', '/api/admin/push', { body: device }); assert.ok([200, 201].includes(joined.status), joined.text); device.id = joined.data.id;
    assert.ok(!joined.text.includes('127.0.0.1:8799') && !joined.text.includes(device.auth));
    assert.equal((await call('POST', '/api/admin/push/test', { body: { id: device.id } })).status, 200);
    const seen = got.push.pop(); assert.ok(open(seen).title); assert.equal(seen.headers['content-encoding'], 'aes128gcm');
    const [, jwt, k] = seen.headers.authorization.match(/^vapid t=([^,]+), ?k=(.+)$/); assert.equal(k, key);
    const [h, c, s] = jwt.split('.'); const pub = Buffer.from(key, 'base64url');
    const jwk = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' });
    assert.ok(verify('sha256', Buffer.from(`${h}.${c}`), { key: jwk, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
  });
  await test('the email needs the password, never shows the key again, and sends a test', async () => {
    const mail = { key: 're_full_TESTKEYTESTKEYTESTKEY', sender: 'orders@shop.example', owner: 'owner@example.com', orders: true, password: 'shop password 1', revision: (await call('GET', '/api/admin/mail')).data.mail.revision };
    refused(await call('POST', '/api/admin/mail', { body: { ...mail, password: 'not the password' } }), 403, 'bad-password');
    refused(await call('POST', '/api/admin/mail', { body: { ...mail, sender: 'orders@other.example' } }), 400, 'mail-domain');
    const saved = await call('POST', '/api/admin/mail', { body: mail }); assert.equal(saved.status, 200, saved.text); assert.ok(!saved.text.includes('TESTKEY'));
    refused(await call('POST', '/api/admin/mail', { body: mail }), 409, 'changed-elsewhere');
    assert.equal((await call('POST', '/api/admin/mail/test', { body: {} })).status, 200); const sent = got.mail.pop(); assert.deepEqual(sent.to, ['owner@example.com']); assert.ok(sent.from.startsWith(shop.en)); assert.ok(sent.html.includes(shop.ar) && !/undefined|\$\{/.test(sent.html));
    for (const u of ['/api/admin/mail', shop.contentPath, '/api/admin/content']) assert.ok(!(await call('GET', u)).text.includes('TESTKEY'), u);
  });

  console.log('\nOrders');
  await test('an order is saved once and told three ways; only the owner’s email holds the customer', async () => {
    got.telegram.length = 0; got.push.length = 0; got.mail.length = 0;
    const body = good(); const r = await order(body); assert.equal(r.status, 201, r.text); assert.equal(r.data.no, `${shop.prefix}-1001`);
    const again = await order(body); assert.equal(again.status, 200); assert.equal(again.data.no, r.data.no); await wait(900);
    assert.deepEqual([got.telegram.length, got.push.length, got.mail.length], [1, 1, 1]);
    const alert = open(got.push[0]); assert.equal(alert.no, r.data.no); assert.equal(alert.fresh, 1); assert.ok(alert.title.includes(r.data.no) && alert.body.length > 5, JSON.stringify(alert));
    const mail = got.mail[0]; assert.ok(mail.subject.includes(r.data.no) && mail.html.includes(`${shop.adminPath}${shop.ordersAt || '#orders'}/${r.data.no}`), mail.html.slice(-600));
    assert.deepEqual(mail.to, ['owner@example.com']); for (const word of HIDE) assert.ok(mail.html.includes(word) && mail.text.includes(word), `${word} in the email`); assert.ok(!/undefined|\[object|NaN/.test(JSON.stringify(mail)), mail.text);
    for (const said of [got.telegram[0].text, JSON.stringify(alert)]) { assert.ok(!/undefined|\[object|NaN/.test(said), said.slice(0, 300)); for (const word of HIDE) assert.ok(!said.includes(word), `${word} in ${said.slice(0, 80)}`); }
    const saved = (await call('GET', '/api/admin/orders')).data.orders[0]; assert.equal(saved.no, r.data.no); for (const word of HIDE) assert.ok(JSON.stringify(saved).includes(word), word); shop.saved(saved, assert);
  });
  await test('one form sent six times at once is one order and one alert', async () => {
    got.telegram.length = 0; const body = good(); const all = await Promise.all(Array.from({ length: 6 }, () => order(body)));
    assert.equal(new Set(all.map((r) => r.data.no)).size, 1); await wait(700); assert.equal(got.telegram.length, 1);
  });
  await test('twelve customers at once get twelve numbers, and the thirteenth from one address waits', async () => {
    await clear(); const all = await Promise.all(Array.from({ length: 12 }, () => order(good())));
    assert.deepEqual(all.map((r) => r.status), Array(12).fill(201)); assert.equal(new Set(all.map((r) => r.data.no)).size, 12); refused(await order(good()), 429, 'locked'); await clear();
  });
  await test('tricks are refused', async () => {
    for (const [change, status, error] of [[{ consent: false }, 400, 'consent'], [{ website: 'http://spam' }, 400, 'bad'], [{ token: 'x' }, 400, 'token'], ...shop.tricks(live)]) refused(await order(good(change)), status, error);
    refused(await order(good(), { origin: 'https://evil.example' }), 403, 'origin'); refused(await order(good(), { type: 'text/plain' }), 415, 'type');
    refused(await order(good({ notes: 'x'.repeat(20000) })), 413, 'too-big'); refused(await call('POST', '/api/order', { body: '[1]', raw: true }), 400, 'json');
  });
  for (const run of shop.more || []) await test(run.name, () => run.run({ assert, order, good, publish, call, refused, clear, live: () => live }));
  await shopperTests({ test, assert, call, refused, clear, sql, wait, got, order, good, prefix: shop.prefix, shop: [shop.en, shop.ar], reset: shop.reset || '/#/reset/', escape: shop.typed, HIDE });
  await attackTests({ test, assert, call, refused, clear, sql, order, good, password: 'shop password 1', shopName: shop.en });
  await test('an order stands while the alert services are down, gone or silent', async () => {
    await clear();
    for (const mode of ['down', 'gone', 'hang']) { got.mode = mode; const began = Date.now(); const r = await order(good()); assert.equal(r.status, 201, r.text); assert.ok(Date.now() - began < 3000, `${mode}: the customer waited`); await wait(mode === 'hang' ? 100 : 600); }
    got.mode = 'ok'; assert.equal((await call('GET', '/api/admin/push')).data.push.devices.length, 0, 'a phone that is gone leaves the list');
    const t = (await call('GET', '/api/admin/telegram')).data.telegram; assert.equal((await call('DELETE', '/api/admin/telegram', { body: { revision: t.revision } })).data.telegram.configured, false);
    const m = (await call('GET', '/api/admin/mail')).data.mail; assert.equal((await call('DELETE', '/api/admin/mail', { body: { revision: m.revision } })).status, 200); assert.equal((await sql('SELECT count(*) AS n FROM mail'))[0].n, 0);
  });
  await test('the owner sees, finds, moves, notes and deletes orders', async () => {
    const list = (await call('GET', '/api/admin/orders')).data; const { no } = list.orders[0]; const next = shop.statuses[1];
    assert.equal((await call('PATCH', `/api/admin/orders/${no}`, { body: { status: next } })).data.status, next); assert.equal((await call('PATCH', `/api/admin/orders/${no}`, { body: { note: 'اتصل بعد العصر' } })).data.status, next);
    refused(await call('PATCH', `/api/admin/orders/${no}`, { body: { status: 'paid' } }), 400, 'status');
    const find = async (q, more = '') => (await call('GET', `/api/admin/orders?q=${encodeURIComponent(q)}${more}`)).data.orders.map((o) => o.no);
    assert.deepEqual(await find('', `&status=${next}`), [no]); assert.deepEqual(await find(no), [no]); assert.ok((await find('+962 79 000')).length > 5); assert.ok((await find('٠٧٩٠٠٠')).length > 5); assert.ok((await find('زبون')).length > 5);
    for (const nobody of ['0799999999', "' OR 1=1 --", '%', '_']) assert.deepEqual(await find(nobody), [], nobody);
    assert.equal((await call('DELETE', `/api/admin/orders/${no}`)).status, 200); refused(await call('DELETE', `/api/admin/orders/${no}`), 404, 'not-found');
  });
  await test('signing out ends the session', async () => { assert.equal((await call('POST', '/api/admin/logout', { body: {} })).status, 200); refused(await call('GET', '/api/admin/orders'), 401, 'signed-out'); });
} finally {
  try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already gone */ }
  fake.closeAllConnections?.(); fake.close(); await wait(400); rmSync(state, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failures.length} failed`);
if (/ReferenceError|TypeError|SyntaxError/.test(log)) { console.log(log.match(/.*(ReferenceError|TypeError|SyntaxError).*/g).slice(0, 5).join('\n')); process.exitCode = 1; }
if (failures.length) process.exitCode = 1;
