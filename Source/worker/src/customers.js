// Shopper accounts. One shopper sees only their own orders, found through the session cookie. Guests order as before.
import { Refuse, hex, json, plain, randomHex, readJson, sameText, sha256 } from './http.js';
import { emailOf as strictEmail, limit, line, iso } from './kit.js';
import { visitor } from './limits.js';
import { mailOf, sendReset } from './mail.js';
import { COOKIE, RULES, history, mobileOf } from './shopper-site.js';

const DAYS = 7 * 86400;
const DAILY = 30;        // password emails a day for the whole shop, so the owner's order emails still have room
const now = () => Math.floor(Date.now() / 1000);
const open = (c) => ({ email: c.email, name: c.name, mobile: c.mobile });
const emailOf = (value) => (RULES.emailOf(value) && strictEmail(value) ? strictEmail(value) : '');
const goodPassword = (value) => { const bad = RULES.passwordProblem(value); if (bad) throw new Refuse(400, `password-${bad}`); return value; };
async function derive(password, salt, rounds) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(salt.match(/../g).map((x) => parseInt(x, 16))), iterations: rounds }, key, 256));
}
const hashNew = async (password) => { const salt = randomHex(16); return { salt, rounds: RULES.ROUNDS, hash: await derive(password, salt, RULES.ROUNDS) }; };
const check = async (password, row) => typeof password === 'string' && password.length <= RULES.MAX && sameText(await derive(password, row.salt, row.rounds), row.hash);
// Hashed for an unknown email, so the answer takes as long as it does for a wrong password.
const NOBODY = { hash: '0'.repeat(64), salt: '00112233445566778899aabbccddeeff', rounds: RULES.ROUNDS };

const cookie = (value, seconds) => `${COOKIE}=${value}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${seconds}`;
const tokenOf = (request) => { const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})(?:;|$)`)); return m ? m[1] : ''; };
export async function customerOf(request, env) {
  const token = tokenOf(request);
  if (!token) return null;
  return env.DB.prepare('SELECT c.* FROM customer_sessions s JOIN customers c ON c.id = s.customer_id AND c.generation = s.generation WHERE s.token_hash = ? AND s.expires > ?').bind(await sha256(token), now()).first();
}
const mustBe = async (request, env) => { const c = await customerOf(request, env); if (!c) throw new Refuse(401, 'signed-out'); return c; };
// The session opens only if the password has not changed since it was checked.
const openSession = async (env, id, generation) => { const token = randomHex(32); return { token, add: env.DB.prepare('INSERT INTO customer_sessions (token_hash, customer_id, generation, expires) SELECT ?, id, generation, ? FROM customers WHERE id = ? AND generation = ? RETURNING customer_id').bind(await sha256(token), now() + DAYS, id, generation) }; };
const signedIn = (customer, token, status = 200) => json({ ok: true, customer: open(customer) }, status, { 'Set-Cookie': cookie(token, DAYS) });
function details(body) {
  const name = line(body.name, 80);
  const mobile = body.mobile ? mobileOf(plain(String(body.mobile), 40)) : '';
  if (name.length < 2) throw new Refuse(400, 'name');
  if (body.mobile && !mobile) throw new Refuse(400, 'mobile');
  return { name, mobile };
}

async function register(request, env) {
  const body = await readJson(request, 4096);
  const email = emailOf(body.email);
  if (!email) throw new Refuse(400, 'bad-email');
  const { name, mobile } = details(body);
  if (body.consent !== true) throw new Refuse(400, 'consent');
  goodPassword(body.password);
  await limit(env, `join:${await visitor(request, env)}`, 10, 3600);
  if (await env.DB.prepare('SELECT 1 FROM customers WHERE email = ?').bind(email).first()) throw new Refuse(409, 'email-in-use');
  const p = await hashNew(body.password);
  const id = randomHex(16);
  const made = await env.DB.prepare('INSERT INTO customers (id, email, name, mobile, hash, salt, rounds, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (email) DO NOTHING RETURNING id').bind(id, email, name, mobile, p.hash, p.salt, p.rounds, iso()).first();
  if (!made) throw new Refuse(409, 'email-in-use');
  const session = await openSession(env, id, 1);
  await session.add.run();
  return signedIn({ email, name, mobile }, session.token, 201);
}
async function login(request, env) {
  const body = await readJson(request, 4096);
  await limit(env, `enter:${await visitor(request, env)}`, 10, 900);
  const email = emailOf(body.email);
  const row = email ? await env.DB.prepare('SELECT * FROM customers WHERE email = ?').bind(email).first() : null;
  const right = await check(body.password, row || NOBODY);
  if (!row || !right) throw new Refuse(403, 'bad-credentials');
  const session = await openSession(env, row.id, row.generation);
  const [added] = await env.DB.batch([session.add, env.DB.prepare('DELETE FROM password_resets WHERE customer_id = ?').bind(row.id)]);
  if (!added.results.length) throw new Refuse(403, 'bad-credentials');
  return signedIn(row, session.token);
}
async function logout(request, env) {
  const token = tokenOf(request);
  if (token) await env.DB.prepare('DELETE FROM customer_sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
}
async function profile(request, env) {
  const me = await mustBe(request, env);
  const { name, mobile } = details(await readJson(request, 4096));
  await limit(env, `profile:${await visitor(request, env)}`, 30, 900);
  const row = await env.DB.prepare('UPDATE customers SET name = ?, mobile = ? WHERE id = ? RETURNING *').bind(name, mobile, me.id).first();
  if (!row) throw new Refuse(401, 'signed-out');
  return json({ ok: true, customer: open(row) });
}
// Setting a password ends every other session and every waiting link.
async function setPassword(env, row, password) {
  const p = await hashNew(password);
  const token = randomHex(32);
  const [changed] = await env.DB.batch([
    env.DB.prepare('UPDATE customers SET hash = ?, salt = ?, rounds = ?, generation = generation + 1 WHERE id = ? AND generation = ? AND hash = ? RETURNING id').bind(p.hash, p.salt, p.rounds, row.id, row.generation, row.hash),
    env.DB.prepare('DELETE FROM customer_sessions WHERE customer_id = ?1 AND generation < (SELECT generation FROM customers WHERE id = ?1)').bind(row.id),
    env.DB.prepare('DELETE FROM password_resets WHERE customer_id = ?1 AND generation < (SELECT generation FROM customers WHERE id = ?1)').bind(row.id),
    env.DB.prepare('INSERT INTO customer_sessions (token_hash, customer_id, generation, expires) SELECT ?, id, generation, ? FROM customers WHERE id = ? AND hash = ?').bind(await sha256(token), now() + DAYS, row.id, p.hash),
  ]);
  return changed.results.length ? token : '';
}
async function password(request, env) {
  const me = await mustBe(request, env);
  const body = await readJson(request, 4096);
  goodPassword(body.password);
  await limit(env, `password:${await visitor(request, env)}`, 5, 900);
  if (!(await check(body.current, me))) throw new Refuse(403, 'wrong-password');
  const token = await setPassword(env, me, body.password);
  if (!token) throw new Refuse(409, 'conflict');
  return signedIn(me, token);
}
async function orders(request, env) {
  const me = await mustBe(request, env);
  const asked = new URL(request.url).searchParams.get('before');
  if (asked !== null && !/^\d{1,12}$/.test(asked)) throw new Refuse(400, 'cursor');
  return json({ ok: true, ...(await history(env, me.id, asked === null ? Number.MAX_SAFE_INTEGER : Number(asked))) });
}
// The answer is the same, and as quick, whether or not the address has an account.
async function forgot(request, env, ctx) {
  const body = await readJson(request, 4096);
  const mail = await mailOf(env);
  if (!mail.ready || !mail.resets) throw new Refuse(503, 'not-configured');
  const email = emailOf(body.email);
  if (!email) throw new Refuse(400, 'bad-email');
  await limit(env, `forgot:${await visitor(request, env)}`, 5, 3600);
  ctx.waitUntil((async () => {
    const row = await env.DB.prepare('SELECT * FROM customers WHERE email = ?').bind(email).first();
    if (!row) return;
    await limit(env, `forgot:who:${row.id}`, 3, 3600);
    await limit(env, 'forgot:all', DAILY, 86400);
    const token = randomHex(32);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM password_resets WHERE customer_id = ?1 AND token_hash NOT IN (SELECT token_hash FROM password_resets WHERE customer_id = ?1 ORDER BY expires DESC LIMIT 2)').bind(row.id),
      env.DB.prepare('INSERT INTO password_resets (token_hash, customer_id, generation, expires) VALUES (?, ?, ?, ?)').bind(await sha256(token), row.id, row.generation, now() + 1800),
    ]);
    await sendReset(env, mail, { to: row.email, token, lang: body.lang === 'en' ? 'en' : 'ar' });
  })().catch((error) => { console.warn('password email not sent:', error?.code || 'failed'); }));
  return json({ ok: true });
}
async function reset(request, env) {
  const body = await readJson(request, 4096);
  goodPassword(body.password);
  await limit(env, `reset:${await visitor(request, env)}`, 10, 900);
  const token = typeof body.token === 'string' && /^[a-f0-9]{64}$/.test(body.token) ? body.token : '';
  const row = token ? await env.DB.prepare('SELECT c.* FROM password_resets r JOIN customers c ON c.id = r.customer_id AND c.generation = r.generation WHERE r.token_hash = ? AND r.expires > ?').bind(await sha256(token), now()).first() : null;
  const opened = row ? await setPassword(env, row, body.password) : '';
  if (!opened) throw new Refuse(400, 'reset-expired');
  return signedIn(row, opened);
}
// Called after the address of the page was checked (sameOrigin) for everything but GET.
export async function customerRoutes(name, request, env, ctx) {
  const route = `${request.method} ${name}`;
  if (route === 'GET session') { const c = await customerOf(request, env); const mail = await mailOf(env); return json({ ok: true, customer: c ? open(c) : null, resetAvailable: mail.ready && mail.resets }); }
  if (route === 'POST register') return register(request, env);
  if (route === 'POST login') return login(request, env);
  if (route === 'POST logout') return logout(request, env);
  if (route === 'PATCH profile') return profile(request, env);
  if (route === 'POST password') return password(request, env);
  if (route === 'GET orders') return orders(request, env);
  if (route === 'POST forgot') return forgot(request, env, ctx);
  if (route === 'POST reset') return reset(request, env);
  throw new Refuse(404, 'not-found');
}

// ---------- for the owner ----------
// Who has an account, and removing one when its shopper asks. The orders stay, without the account.
export async function listCustomers(request, env) {
  const url = new URL(request.url);
  const before = url.searchParams.get('before') || '';
  if (before && !/^\d{1,12}$/.test(before)) throw new Refuse(400, 'cursor');
  const q = plain(url.searchParams.get('q') || '', 60).toLowerCase().replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const digits = /^[\d\s+()-]{3,}$/.test(q) ? q.replace(/\D/g, '').replace(/^(00)?962/, '0') : '';   // a mobile, however it is written
  const { results } = await env.DB.prepare(`SELECT c.seq, c.id, c.email, c.name, c.mobile, c.at, (SELECT count(*) FROM orders o WHERE o.customer_id = c.id) AS orders FROM customers c
    WHERE (?1 = 0 OR c.seq < ?1) AND (?2 = '' OR instr(lower(c.name), ?2) > 0 OR instr(c.email, ?2) > 0 OR (?3 <> '' AND instr(c.mobile, ?3) > 0)) ORDER BY c.seq DESC LIMIT 51`).bind(Number(before), q, digits).all();
  return json({ ok: true, customers: results.slice(0, 50).map(({ seq, ...c }) => c), next: results.length > 50 ? results[49].seq : null });
}
export async function removeCustomer(request, env) {
  const { id } = await readJson(request, 4096);
  if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id)) throw new Refuse(400, 'bad');
  const done = await env.DB.batch([
    env.DB.prepare('UPDATE orders SET customer_id = NULL WHERE customer_id = ?').bind(id), env.DB.prepare('DELETE FROM customer_sessions WHERE customer_id = ?').bind(id),
    env.DB.prepare('DELETE FROM password_resets WHERE customer_id = ?').bind(id), env.DB.prepare('DELETE FROM customers WHERE id = ? RETURNING id').bind(id),
  ]);
  if (!done.at(-1).results.length) throw new Refuse(404, 'not-found');
  return json({ ok: true });
}
