// Orders: checked in site.js against the published content, saved once, then announced.
import { json, readJson, plain, Refuse, sameOrigin, siteUrl } from './http.js';
import { take, visitor } from './limits.js';
import { published } from './content.js';
import { announceOrder } from './announce.js';
import { customerOf } from './customers.js';
import { SITE, takeOrder } from './site.js';

const HOUR = 3600;
const DAY = 86400;
const PAGE = 50;
const findOrder = (env, token) => env.DB.prepare('SELECT no, total FROM orders WHERE token = ?').bind(token).first();

export async function placeOrder(request, env, ctx) {
  sameOrigin(request);
  const body = await readJson(request, 16384);
  const token = typeof body.token === 'string' && /^[a-f0-9]{32}$/.test(body.token) ? body.token : '';
  if (!token) throw new Refuse(400, 'token');
  // The same form sent again returns its first order, even if something has changed since.
  const before = await findOrder(env, token);
  if (before) return json({ ok: true, repeat: true, ...before });
  if (body.website) throw new Refuse(400, 'bad');   // a field people never see: only robots fill it
  if (body.consent !== true) throw new Refuse(400, 'consent');
  const order = takeOrder(body, await published(env));

  // Generous per address, because many phones share one mobile network address.
  const who = await visitor(request, env);
  await take(env, [[`order-h:${who}`, 12, HOUR], [`order-d:${who}`, 40, DAY]]);
  // The shop's own limit counts only tries that passed the visitor's, or one visitor could use it up for everyone.
  await take(env, [['order-h:all', 400, HOUR], ['order-d:all', 3000, DAY]]);
  const at = new Date().toISOString();
  const customer = await customerOf(request, env);   // from the session cookie only, never from the form
  try {
    await env.DB.batch([
      env.DB.prepare("UPDATE counters SET value = value + 1 WHERE name = 'order'"),
      env.DB.prepare(`INSERT INTO orders (no, token, at, status, lang, name, mobile, data, total, customer_id) SELECT '${SITE.prefix}-' || value, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT id FROM customers WHERE id = ?) FROM counters WHERE name = 'order'`)
        .bind(token, at, SITE.statuses[0], body.lang === 'en' ? 'en' : 'ar', order.name, order.mobile, JSON.stringify(order.data), order.total ?? null, customer?.id ?? null),
    ]);
  } catch (error) {
    const first = await findOrder(env, token);   // sent twice at the same moment
    if (first) return json({ ok: true, repeat: true, ...first });
    throw error;
  }
  const saved = await findOrder(env, token);
  ctx.waitUntil(announceOrder(env, { ...order, no: saved.no, link: `${siteUrl(request, env)}${SITE.start}${SITE.ordersAt || '#orders'}/${saved.no}` }));
  return json({ ok: true, ...saved }, 201);
}

const shown = ({ data, ...o }) => ({ ...JSON.parse(data), ...o });
export async function listOrders(request, env) {
  const url = new URL(request.url);
  const status = SITE.statuses.includes(url.searchParams.get('status')) ? url.searchParams.get('status') : '';
  const cursor = Number(url.searchParams.get('before')) || 0;
  if (!Number.isSafeInteger(cursor) || cursor < 0) throw new Refuse(400, 'cursor');
  const q = plain(url.searchParams.get('q') || '', 60).toLowerCase();
  const typed = q.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const digits = /^[\d\s+()-]{3,}$/.test(typed) ? typed.replace(/\D/g, '').replace(/^(00)?962/, '0') : '';   // a mobile, however it is written
  const [orders, counts] = await env.DB.batch([
    env.DB.prepare(`SELECT seq, no, at, status, lang, name, mobile, data, total, note FROM orders WHERE (?1 = '' OR status = ?1) AND (?2 = 0 OR seq < ?2)
      AND (?3 = '' OR instr(lower(no), ?3) > 0 OR instr(lower(name), ?3) > 0 OR (?4 <> '' AND instr(mobile, ?4) > 0)) ORDER BY seq DESC LIMIT ${PAGE + 1}`).bind(status, cursor, q, digits),
    env.DB.prepare('SELECT status, count(*) AS n FROM orders GROUP BY status'),
  ]);
  return json({ ok: true, orders: orders.results.slice(0, PAGE).map(shown), more: orders.results.length > PAGE, counts: Object.fromEntries(counts.results.map((c) => [c.status, c.n])) });
}

export async function changeOrder(request, env, no) {
  if (request.method === 'DELETE') {
    const gone = await env.DB.prepare('DELETE FROM orders WHERE no = ? RETURNING no').bind(no).first();
    if (!gone) throw new Refuse(404, 'not-found');
    return json({ ok: true });
  }
  const body = await readJson(request, 4096);
  const status = body.status === undefined ? null : body.status;
  if (status !== null && !SITE.statuses.includes(status)) throw new Refuse(400, 'status');
  const note = body.note === undefined ? null : plain(body.note, 500);
  if (status === null && note === null) throw new Refuse(400, 'nothing');
  const done = await env.DB.prepare('UPDATE orders SET status = coalesce(?, status), note = coalesce(?, note) WHERE no = ? RETURNING status, note').bind(status, note, no).first();
  if (!done) throw new Refuse(404, 'not-found');
  return json({ ok: true, ...done });
}
