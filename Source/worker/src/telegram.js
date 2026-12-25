// Order alerts to the owner through the shop's own Telegram bot. The owner connects it in the
// admin panel. The token stays in the database: no answer from here ever contains it.
import { json, readJson, plain, randomHex, Refuse, siteUrl } from './http.js';
import { take } from './limits.js';
import { SITE } from './site.js';

const WAIT = 6000;
const tokenOk = (v) => typeof v === 'string' && /^\d{6,14}:[A-Za-z0-9_-]{30,64}$/.test(v);
const chatOk = (v) => /^-?\d{4,20}$/.test(v);
// A stand-in address is accepted only on this machine, for the tests.
const home = (env) => (/^http:\/\/127\.0\.0\.1:\d+$/.test(env.TELEGRAM_API || '') ? env.TELEGRAM_API : 'https://api.telegram.org');

// Calls the bot service and turns every outcome into one of a few fixed codes.
async function call(env, token, method, data = {}) {
  const stop = new AbortController();
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => { stop.abort(); reject(new Error('slow')); }, WAIT); });
  try {
    const work = (async () => {
      const answer = await fetch(`${home(env)}/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), redirect: 'manual', signal: stop.signal });
      if (answer.status === 401 || answer.status === 404) return { error: 'bad-token' };
      if (answer.status === 429) return { error: 'busy' };
      if (answer.status === 409) return { error: 'other-reader' };
      if (answer.status === 400 || answer.status === 403) return { error: 'bad-chat' };
      if (answer.status !== 200) return { error: 'unreachable' };
      const body = await answer.json();
      return body?.ok === true ? { result: body.result } : { error: 'unreachable' };
    })();
    return await Promise.race([work, late]);
  } catch { return { error: 'unreachable' }; } finally { clearTimeout(timer); }
}

const load = (env) => env.DB.prepare('SELECT token, bot, chat, enabled, revision, ok_at, failed_at, failure FROM alerts WHERE id = 1').first();
const facts = (r) => (r ? { configured: true, bot: r.bot, chat: r.chat, enabled: r.enabled === 1, revision: r.revision, okAt: r.ok_at, failedAt: r.failed_at, failure: r.failure } : { configured: false, bot: '', chat: '', enabled: false, revision: '', okAt: '', failedAt: '', failure: '' });
export const alertStatus = async (env) => json({ ok: true, telegram: facts(await load(env)) });

export async function saveAlerts(request, env) {
  const body = await readJson(request, 4096);
  const now = await load(env);
  if ((body.revision || '') !== (now?.revision || '')) throw new Refuse(409, 'conflict');
  const typed = plain(body.token, 100);
  const token = typed || now?.token || '';
  if (!tokenOk(token)) throw new Refuse(400, 'bad-token');
  const chat = plain(String(body.chat ?? ''), 24);
  if (!chatOk(chat)) throw new Refuse(400, 'bad-chat');
  const enabled = body.enabled === true ? 1 : 0;
  let bot = now?.bot || '';
  // Turning alerts off works even when the service cannot be reached.
  const same = !typed && now && now.chat === chat;
  if (!(same && !enabled)) {
    await take(env, [['telegram', 30, 900]]);
    const me = await call(env, token, 'getMe');
    if (me.error) throw new Refuse(502, me.error);
    if (me.result?.is_bot !== true) throw new Refuse(502, 'bad-token');
    bot = plain(me.result.username, 64);
    const target = await call(env, token, 'getChat', { chat_id: chat });
    if (target.error) throw new Refuse(502, target.error);
  }
  const revision = randomHex(16);
  const saved = now
    ? await env.DB.prepare("UPDATE alerts SET token = ?, bot = ?, chat = ?, enabled = ?, revision = ?, failure = '', failed_at = '' WHERE id = 1 AND revision = ? RETURNING revision").bind(token, bot, chat, enabled, revision, now.revision).first()
    : await env.DB.prepare('INSERT INTO alerts (id, token, bot, chat, enabled, revision) VALUES (1, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING RETURNING revision').bind(token, bot, chat, enabled, revision).first();
  if (!saved) throw new Refuse(409, 'conflict');
  return alertStatus(env);
}

export async function removeAlerts(request, env) {
  const body = await readJson(request, 1024);
  const gone = await env.DB.prepare('DELETE FROM alerts WHERE id = 1 AND revision = ? RETURNING id').bind(plain(body.revision, 64)).first();
  if (!gone && (await load(env))) throw new Refuse(409, 'conflict');
  return alertStatus(env);
}

// Lists the chats that wrote to the bot lately, for the owner to pick from. Reading never marks
// messages as read and never touches a webhook.
export async function findChats(request, env) {
  const body = await readJson(request, 1024);
  const typed = plain(body.token, 100);
  const token = typed || (await load(env))?.token || '';
  if (!tokenOk(token)) throw new Refuse(400, 'bad-token');
  await take(env, [['telegram', 30, 900]]);
  const updates = await call(env, token, 'getUpdates', { limit: 100, timeout: 0 });
  if (updates.error) throw new Refuse(502, updates.error);
  const found = new Map();
  for (const u of Array.isArray(updates.result) ? updates.result : []) {
    const chat = (u?.message || u?.edited_message || u?.channel_post || u?.my_chat_member)?.chat;
    if (!chat || !chatOk(String(chat.id))) continue;
    found.set(String(chat.id), { id: String(chat.id), type: plain(chat.type, 20), name: plain(chat.title || [chat.first_name, chat.last_name].filter(Boolean).join(' ') || chat.username || '', 80) });
  }
  return json({ ok: true, chats: [...found.values()].slice(-10).reverse() });
}

async function send(env, row, text) {
  const sent = await call(env, row.token, 'sendMessage', { chat_id: row.chat, text, link_preview_options: { is_disabled: true } });
  const now = new Date().toISOString();
  await (sent.error
    ? env.DB.prepare('UPDATE alerts SET failed_at = ?, failure = ? WHERE id = 1 AND revision = ?').bind(now, sent.error, row.revision)
    : env.DB.prepare("UPDATE alerts SET ok_at = ?, failed_at = '', failure = '' WHERE id = 1 AND revision = ?").bind(now, row.revision)).run();
  return sent.error || '';
}

export async function testAlert(request, env) {
  await readJson(request, 1024);
  const row = await load(env);
  if (!row) throw new Refuse(409, 'not-connected');
  await take(env, [['telegram', 30, 900]]);
  const error = await send(env, row, `رسالة تجربة من موقع ${SITE.ar}. التنبيهات واصلة.\n${siteUrl(request, env)}${SITE.start}`);
  if (error) throw new Refuse(502, error);
  return alertStatus(env);
}

// Runs after the order is saved. Whatever happens here, the order stands.
export async function alertOrder(env, text) {
  try { const row = await load(env); if (row && row.enabled === 1) await send(env, row, text.slice(0, 3900)); } catch (error) { console.error('order alert', error?.name); }
}
