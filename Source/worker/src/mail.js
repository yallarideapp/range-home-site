// Email through Resend. Off until the owner fills it in from the admin panel, or the site's
// Cloudflare settings hold RESEND_API_KEY, MAIL_FROM and SITE_URL. What the owner typed in the
// panel comes first. What a visitor typed is escaped before it reaches an email.
import { Refuse, emailOf, iso, json, limit, randomHex, readJson } from './kit.js';
import { SITE } from './site.js';

const localOnly = (value) => (/^http:\/\/127\.0\.0\.1:\d+$/.test(value || '') ? value : '');
const resend = (env) => localOnly(env.RESEND_URL) || 'https://api.resend.com';
const address = (value) => { try { const u = new URL(value || ''); return u.protocol === 'https:' || u.hostname === '127.0.0.1' ? u.origin : ''; } catch { return ''; } };
export const siteUrl = (env) => address(env.SITE_URL);
// Resend's own trial sender reaches only the email that opened the Resend account: enough for the
// owner's alerts before there is a domain, never for customers.
const TRIAL = 'onboarding@resend.dev';

const row = (env) => env.DB.prepare('SELECT * FROM mail WHERE id = 1').first();
export async function mailOf(env) {
  const r = await row(env);
  const mail = r ? { source: 'panel', key: r.api_key, from: `${SITE.en} <${r.sender}>`, sender: r.sender, owner: r.owner, site: siteUrl(env) || r.site, orders: !!r.orders_on, resets: !!r.resets_on && r.sender !== TRIAL, revision: r.revision, lastAt: r.last_at, lastResult: r.last_result }
    : { source: env.RESEND_API_KEY && env.MAIL_FROM && siteUrl(env) ? 'server' : '', key: env.RESEND_API_KEY, from: env.MAIL_FROM, sender: emailOf(String(env.MAIL_FROM || '').replace(/^.*<([^<>]+)>\s*$/, '$1')), owner: emailOf(env.ADMIN_EMAIL), site: siteUrl(env), orders: true, resets: true, revision: '' };
  mail.ready = !!mail.source;
  return mail;
}

// Resend's answers as the few the panel explains. Its own words are never passed on.
function codeOf(status, name) {
  if (name === 'daily_quota_exceeded' || name === 'monthly_quota_exceeded') return 'quota';
  if (status === 401 || name === 'restricted_api_key' || name === 'suspended_api_key' || name === 'invalid_api_key') return 'key';
  if (status === 403) return 'domain';
  if (status === 429 || status >= 500) return 'down';
  return 'sender';
}
export async function sendMail(env, mail, { to, subject, html, text, key }) {
  let code = 'down';
  try {
    const answer = await fetch(`${resend(env)}/emails`, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(6000), headers: { authorization: `Bearer ${mail.key}`, 'content-type': 'application/json', 'idempotency-key': key }, body: JSON.stringify({ from: mail.from, to: [to], subject, html, text }) });
    if (answer.ok) { code = 'ok'; await answer.body?.cancel(); } else code = codeOf(answer.status, (await answer.json().catch(() => ({})))?.name);
  } catch { /* no answer in time */ }
  if (code !== 'ok') console.warn('email not accepted:', code);
  if (mail.source === 'panel') await env.DB.prepare('UPDATE mail SET last_at = ?, last_result = ? WHERE id = 1 AND revision = ?').bind(iso(), code, mail.revision).run();
  return code;
}
const safe = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])).replace(/\n/g, '<br>');
const frame = (rtl, title, text, link, button, foot) => `<!doctype html><html lang="${rtl ? 'ar' : 'en'}" dir="${rtl ? 'rtl' : 'ltr'}"><body style="margin:0;background:${SITE.email.back};font-family:Tahoma,Arial,sans-serif;color:${SITE.email.ink}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:${SITE.email.paper};border-top:8px solid ${SITE.email.bar}"><tr><td style="padding:28px"><p style="margin:0 0 18px;font-size:20px;font-weight:bold">${rtl ? SITE.ar : SITE.en}</p><p style="margin:0 0 8px;font-size:17px;font-weight:bold">${title}</p><p style="margin:0 0 22px;font-size:15px;line-height:1.8">${text}</p><p style="margin:0 0 22px"><a href="${link}" style="display:inline-block;background:${SITE.email.bar};color:${SITE.email.barInk};text-decoration:none;padding:13px 24px;font-size:16px;font-weight:bold">${button}</a></p><p style="margin:0;font-size:13px;line-height:1.8;color:${SITE.email.muted}">${foot}</p></td></tr></table></td></tr></table></body></html>`;
// facts: [[label, value], …], already plain text. The email goes to the owner's own inbox.
export async function sendOrderNotice(env, mail, { no, title, facts, link }) {
  const rows = facts.filter(([, value]) => value).map(([label, value]) => `<strong>${safe(label)}:</strong> ${safe(value)}`).join('<br>');
  return sendMail(env, mail, { to: mail.owner, subject: `${title} ${no} — ${SITE.ar}`, html: frame(true, `${title} ${no}`, rows, link, 'افتح الطلب في لوحة التحكم', 'وصلتك هذه الرسالة لأنك طلبت إشعاراً بكل طلب جديد.'), text: `${title} ${no}\n\n${facts.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n')}\n\n${link}`, key: `order-${no}` });
}

// The link that sets a new password. Nothing a shopper typed is in this email, not even the name.
export async function sendReset(env, mail, { to, token, lang }) {
  const rtl = lang !== 'en';
  const link = `${mail.site}${typeof SITE.reset === 'function' ? SITE.reset(lang) : SITE.reset || '/#/reset/'}${token}`;
  const title = rtl ? 'إعادة تعيين كلمة السر' : 'Reset your password';
  const text = rtl ? 'اضغط الزر لاختيار كلمة سر جديدة.' : 'Use the button to choose a new password.';
  const foot = rtl ? 'يعمل الرابط 30 دقيقة ولمرة واحدة. إذا لم تطلب ذلك، فتجاهل هذه الرسالة.' : 'The link works once, for 30 minutes. If you did not ask for this, ignore this email.';
  return sendMail(env, mail, { to, subject: `${title} — ${rtl ? SITE.ar : SITE.en}`, html: frame(rtl, title, text, link, rtl ? 'اختر كلمة سر جديدة' : 'Choose a new password', foot), text: `${title}\n\n${text}\n${link}\n\n${foot}`, key: `reset-${token.slice(0, 24)}` });
}

// ---------- the owner's settings ----------
const fail = (code) => { throw new Refuse(code === 'down' ? 502 : 400, `mail-${code}`); };
// The key itself never leaves the server.
const open = (m) => ({ ok: true, mail: { source: m.source, sender: m.sender, owner: m.owner, orders: m.orders, resets: m.resets, trial: m.sender === TRIAL, site: m.site, revision: m.revision, lastAt: m.lastAt || '', lastResult: m.lastResult || '' } });
// Asks Resend about the key and the sender's domain without sending anything.
async function check(env, key, sender) {
  let status; let data;
  try {
    const answer = await fetch(`${resend(env)}/domains`, { redirect: 'manual', signal: AbortSignal.timeout(6000), headers: { authorization: `Bearer ${key}` } });
    status = answer.status; data = await answer.json();
  } catch { return 'down'; }
  // A key that may only send cannot list the domains. That is the safest kind of key.
  if (data?.name === 'restricted_api_key' && status === 401) return '';
  if (status === 429 || status >= 500) return 'down';
  if (status !== 200) return 'key';
  if (sender === TRIAL || !Array.isArray(data?.data)) return '';
  const domain = data.data.find((d) => d?.name === sender.split('@')[1]);
  if (!domain) return data.has_more ? '' : 'domain';
  return ['not_started', 'pending', 'failed'].includes(domain.status) ? 'domain' : '';
}
// `prove` checks the owner's password: these settings decide where word of the orders goes.
export async function mailRoutes(name, request, env, prove) {
  const saved = await mailOf(env);
  if (request.method === 'GET' && !name) return json(open(saved));
  const body = await readJson(request);
  await limit(env, 'mail:admin', 30, 600);
  if (request.method === 'DELETE' && !name) {
    const gone = await env.DB.prepare('DELETE FROM mail WHERE id = 1 AND revision = ? RETURNING id').bind(String(body.revision || '')).first();
    if (!gone) throw new Refuse(409, 'changed-elsewhere');
    return json(open(await mailOf(env)));
  }
  if (request.method !== 'POST') throw new Refuse(404, 'not-found');
  if (name === 'test') {
    if (!saved.ready || !saved.owner) fail('key');
    const code = await sendMail(env, saved, { to: saved.owner, subject: `رسالة تجربة — ${SITE.ar}`, html: frame(true, 'رسالة تجربة', `يعمل البريد في موقع ${SITE.ar}. ستصل الطلبات الجديدة إلى هنا.`, `${saved.site}${SITE.start}`, 'افتح لوحة التحكم', 'أُرسلت هذه الرسالة من لوحة التحكم بطلب منك.'), text: `رسالة تجربة\n\nيعمل البريد في موقع ${SITE.ar}.\n${saved.site}${SITE.start}`, key: `test-${randomHex(12)}` });
    if (code !== 'ok') fail(code);
    return json(open(await mailOf(env)));
  }
  if (name) throw new Refuse(404, 'not-found');
  if (saved.revision !== String(body.revision || '')) throw new Refuse(409, 'changed-elsewhere');
  const typed = String(body.key || '').trim();
  if (typed && !/^re_[A-Za-z0-9_]{8,120}$/.test(typed)) fail('key');
  const key = typed || (saved.source === 'panel' ? saved.key : '');
  if (!key) fail('key');
  const sender = emailOf(body.sender); const owner = emailOf(body.owner);
  if (!sender) fail('sender');
  if (!owner) fail('owner');
  const site = siteUrl(env) || address(new URL(request.url).origin);
  if (!site) fail('site');
  await prove(request, env, body.password);
  const bad = await check(env, key, sender);
  if (bad) fail(bad);
  const done = await env.DB.prepare(`INSERT INTO mail (id, api_key, sender, owner, site, orders_on, resets_on, revision) SELECT 1, ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE ?8 = '' OR EXISTS (SELECT 1 FROM mail WHERE id = 1 AND revision = ?8)
    ON CONFLICT (id) DO UPDATE SET api_key = ?1, sender = ?2, owner = ?3, site = ?4, orders_on = ?5, resets_on = ?6, revision = ?7, last_at = NULL, last_result = NULL WHERE mail.revision = ?8 RETURNING id`).bind(key, sender, owner, site, body.orders === true ? 1 : 0, body.resets === true && sender !== TRIAL ? 1 : 0, randomHex(8), saved.revision).first();
  if (!done) throw new Refuse(409, 'changed-elsewhere');
  return json(open(await mailOf(env)));
}
