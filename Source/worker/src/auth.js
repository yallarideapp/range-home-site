// The site's one admin: a setup code makes the password once, then the password signs in.
import { json, readJson, randomHex, sha256, sameText, hex, Refuse } from './http.js';
import { giveBack, take, visitor } from './limits.js';
import { SITE } from './site.js';
import { RULES } from './shopper-site.js';

const COOKIE = SITE.cookie;
const HOURS = 12;
const KEPT = 30 * 24;   // "keep me signed in on this device"
const ROUNDS = 20000;   // the most that fits the free plan's processor time; kept on the row, so it can change later
export const PASSWORD_MIN = 10;
const TRIES = 5;
const WINDOW = 900;

async function derive(password, salt, rounds) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bytes = new Uint8Array(salt.match(/../g).map((x) => parseInt(x, 16)));
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes, iterations: rounds }, key, 256));
}
function newPassword(value) {
  if (typeof value !== 'string' || value.length > 200) throw new Refuse(400, 'password');
  if ([...value].length < PASSWORD_MIN) throw new Refuse(400, 'password-short');
  const weak = RULES.passwordProblem(value) || (easy(value) ? 'common' : '');
  if (weak) throw new Refuse(400, `password-${weak}`);
  return value;
}
// What a stranger tries first: the shop's own name with a number, or one key held down.
function easy(value) {
  const typed = value.toLowerCase();
  const names = `${SITE.en} ${SITE.ar} admin password`.toLowerCase().split(/\s+/).map((w) => w.replace(/[^\p{L}]/gu, '')).filter((w) => w.length > 2).sort((a, b) => b.length - a.length);
  return new Set(typed).size < 4 || names.reduce((left, w) => left.replaceAll(w, ''), typed.replace(/[^\p{L}]/gu, '')) === '';
}
const cookie = (value, seconds) => `${COOKIE}=${value}; Path=/api/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=${seconds}`;
const tokenOf = (request) => { const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})(?:;|$)`)); return m ? m[1] : ''; };
const seconds = () => Math.floor(Date.now() / 1000);

export async function signedIn(request, env) {
  const token = tokenOf(request);
  if (!token) return false;
  const hit = await env.DB.prepare('SELECT 1 AS ok FROM sessions s JOIN admin a ON a.id = 1 AND a.generation = s.generation WHERE s.token_hash = ? AND s.expires > ?').bind(await sha256(token), seconds()).first('ok');
  return hit === 1;
}
export async function needAdmin(request, env) { if (!(await signedIn(request, env))) throw new Refuse(401, 'signed-out'); }

// The session row is written only while the password it was opened with is still the current one.
const openSession = (env, hash, generation, hours = HOURS) => env.DB.prepare('INSERT INTO sessions (token_hash, generation, expires) SELECT ?, generation, ? FROM admin WHERE id = 1 AND generation = ? RETURNING generation').bind(hash, seconds() + hours * 3600, generation);

export async function status(request, env) {
  const setup = !(await env.DB.prepare('SELECT id FROM admin WHERE id = 1').first());
  return json({ ok: true, setup, configured: !!env.SETUP_CODE, signedIn: setup ? false : await signedIn(request, env), passwordMin: PASSWORD_MIN });
}

export async function setup(request, env) {
  const body = await readJson(request, 4096);
  if (!env.SETUP_CODE || env.SETUP_CODE.length < 12) throw new Refuse(503, 'not-configured');
  if (await env.DB.prepare('SELECT id FROM admin WHERE id = 1').first()) throw new Refuse(409, 'already-setup');
  const who = await visitor(request, env);
  await take(env, [[`setup:${who}`, TRIES, WINDOW]]);
  if (!sameText(await sha256(String(body.code ?? '')), await sha256(env.SETUP_CODE))) { console.warn('admin setup refused: wrong code'); throw new Refuse(403, 'bad-code'); }
  const password = newPassword(body.password);
  const salt = randomHex(16);
  const made = await env.DB.prepare('INSERT INTO admin (id, hash, salt, rounds, generation, updated_at) VALUES (1, ?, ?, ?, 1, ?) ON CONFLICT (id) DO NOTHING RETURNING generation').bind(await derive(password, salt, ROUNDS), salt, ROUNDS, new Date().toISOString()).first();
  if (!made) throw new Refuse(409, 'already-setup');
  const token = randomHex(32);
  await openSession(env, await sha256(token), made.generation).run();
  return json({ ok: true }, 201, { 'Set-Cookie': cookie(token, HOURS * 3600) });
}

async function checkPassword(request, env, given) {
  const who = await visitor(request, env);
  const slot = `login:${who}`;
  // The try is counted before the password is checked, so many at once cannot slip past the limit.
  await take(env, [[slot, TRIES, WINDOW]]);
  const admin = await env.DB.prepare('SELECT hash, salt, rounds, generation FROM admin WHERE id = 1').first();
  if (!admin) throw new Refuse(409, 'needs-setup');
  if (typeof given !== 'string' || given.length > 200 || !sameText(await derive(given, admin.salt, admin.rounds), admin.hash)) { console.warn('admin sign-in refused: wrong password'); throw new Refuse(403, 'bad-password'); }
  await giveBack(env, slot);
  return admin;
}

// Asked again before the email settings change.
export const prove = (request, env, given) => checkPassword(request, env, given);

export async function login(request, env) {
  const body = await readJson(request, 4096);
  const admin = await checkPassword(request, env, body.password);
  const token = randomHex(32);
  const hours = body.keep === true ? KEPT : HOURS;
  if (!(await openSession(env, await sha256(token), admin.generation, hours).first())) throw new Refuse(403, 'bad-password');
  return json({ ok: true }, 200, { 'Set-Cookie': cookie(token, hours * 3600) });
}

export async function changePassword(request, env) {
  const body = await readJson(request, 4096);
  const next = newPassword(body.next);
  const admin = await checkPassword(request, env, body.current);
  const salt = randomHex(16);
  const hash = await derive(next, salt, ROUNDS);
  const token = randomHex(32);
  const generation = admin.generation + 1;
  const [changed] = await env.DB.batch([
    env.DB.prepare('UPDATE admin SET hash = ?, salt = ?, rounds = ?, generation = ?, updated_at = ? WHERE id = 1 AND generation = ? AND hash = ? RETURNING generation').bind(hash, salt, ROUNDS, generation, new Date().toISOString(), admin.generation, admin.hash),
    env.DB.prepare('DELETE FROM sessions WHERE generation < (SELECT generation FROM admin WHERE id = 1)'),
    env.DB.prepare('INSERT INTO sessions (token_hash, generation, expires) SELECT ?, generation, ? FROM admin WHERE id = 1 AND generation = ? AND hash = ?').bind(await sha256(token), seconds() + HOURS * 3600, generation, hash),
  ]);
  if (!changed.results.length) throw new Refuse(409, 'conflict');
  return json({ ok: true }, 200, { 'Set-Cookie': cookie(token, HOURS * 3600) });
}

export async function logout(request, env) {
  const token = tokenOf(request);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
}
