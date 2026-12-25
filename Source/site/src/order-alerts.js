// Order alerts without a server: a Telegram bot message, or a WhatsApp message through CallMeBot,
// when an order is prepared in THIS browser. The token or key is kept in this browser only: it is
// never part of the content, the site file, the backup file or the pages. When the shop gets a
// server, the server sends the alerts instead and nothing is kept in a browser.
import { db } from './store.js';

const KEY = 'alerts';
export const validTelegramToken = (v) => /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/.test(v);
export const validChatId = (v) => /^-?\d{3,20}$/.test(v);
export const validCallMeBotKey = (v) => /^[A-Za-z0-9_-]{3,64}$/.test(v);
export function alertPhone(value) {
  let d = String(value || '').replace(/[\s()+-]/g, '').replace(/^00/, '');
  if (/^07\d{8}$/.test(d)) d = `962${d.slice(1)}`; else if (/^7\d{8}$/.test(d)) d = `962${d}`;
  return /^[1-9]\d{8,14}$/.test(d) ? `+${d}` : '';
}
function config() {
  const c = db.get(KEY, null);
  if (c?.channel === 'telegram' && validTelegramToken(c.token) && validChatId(c.chatId)) return c;
  if (c?.channel === 'whatsapp' && alertPhone(c.phone) && validCallMeBotKey(c.apikey)) return c;
  return null;
}
// A form POST is a simple request, and Telegram lets the page read the answer.
async function telegram(token, method, params) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 9000);
  try {
    const answer = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', body: new URLSearchParams(params), cache: 'no-store', referrerPolicy: 'no-referrer', signal: stop.signal });
    return await answer.json();
  } catch { return { ok: false, network: true }; } finally { clearTimeout(timer); }
}
// What went wrong, as a word the admin turns into a sentence.
const failed = (reply) => ({ status: 'failed', reason: reply.network ? 'network' : reply.error_code === 401 || reply.error_code === 404 ? 'token' : reply.error_code === 400 || reply.error_code === 403 ? 'chat' : 'other' });

export async function sendAlert(text) {
  const c = config();
  if (!c) return { status: 'off' };
  if (c.channel === 'telegram') { const reply = await telegram(c.token, 'sendMessage', { chat_id: c.chatId, text: text.slice(0, 3900) }); return reply.ok ? { status: 'delivered' } : failed(reply); }
  // A browser may not read CallMeBot's answer, so all it can say is that the request left.
  try { await fetch(`https://api.callmebot.com/whatsapp.php?${new URLSearchParams({ phone: c.phone, text: text.slice(0, 1500), apikey: c.apikey })}`, { mode: 'no-cors', cache: 'no-store', referrerPolicy: 'no-referrer' }); return { status: 'sent' }; } catch { return { status: 'failed', reason: 'network' }; }
}
// What the admin may show: never the token or the key.
export function alertsState() { const c = config(); return !c ? null : c.channel === 'telegram' ? { channel: 'telegram', chatId: c.chatId } : { channel: 'whatsapp', phone: c.phone }; }
export function saveAlerts({ channel, token = '', chatId = '', phone = '', apikey = '' }) {
  const old = config();
  const c = channel === 'telegram' ? { channel, token: token || (old?.token ?? ''), chatId } : { channel, phone: alertPhone(phone), apikey: apikey || (old?.apikey ?? '') };
  const ok = channel === 'telegram' ? validTelegramToken(c.token) && validChatId(c.chatId) : Boolean(c.phone) && validCallMeBotKey(c.apikey);
  return ok && db.set(KEY, c);
}
export const clearAlerts = () => db.del(KEY);
// Checks the token first, so a wrong token and a wrong chat number give different answers.
export async function testAlert(text) {
  const c = config();
  if (c?.channel === 'telegram') { const me = await telegram(c.token, 'getMe', {}); if (!me.ok) return failed(me); }
  return sendAlert(text);
}
// The chats that wrote to the bot lately. The owner picks one; nothing is picked for them.
export async function findChats(typed) {
  const token = typed || config()?.token || '';
  if (!validTelegramToken(token)) return { error: 'token' };
  const reply = await telegram(token, 'getUpdates', { limit: '100' });
  if (!reply.ok) return { error: reply.network ? 'network' : reply.error_code === 409 ? 'busy' : 'token' };
  const chats = new Map();
  for (const u of Array.isArray(reply.result) ? reply.result : []) {
    const chat = (u.message || u.edited_message || u.my_chat_member || u.channel_post || {}).chat;
    if (chat && validChatId(String(chat.id))) chats.set(String(chat.id), String(chat.title || [chat.first_name, chat.last_name].filter(Boolean).join(' ') || chat.username || chat.id).slice(0, 60));
  }
  return { chats: [...chats].slice(-6).reverse().map(([id, name]) => ({ id, name })) };
}
