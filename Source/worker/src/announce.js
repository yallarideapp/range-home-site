// Tells the owner about a new order: alerts on the devices that turned them on, the shop's Telegram bot, and
// email. Each runs after the order is saved and none waits for another. A slow or failed alert never touches
// the order: the panel is the full list.
import { mailOf, sendOrderNotice } from './mail.js';
import { limit } from './kit.js';
import { pushAll } from './push.js';
import { alertOrder } from './telegram.js';
import { SITE } from './site.js';

// order.brief: { ar, en }, one line that says what was ordered and never who ordered it: an alert can light up a
// locked screen on a counter. order.lines (Telegram) keeps to the same rule. order.facts, the lines of the email, hold
// the whole order with the customer's details: it goes to the owner's own inbox and nowhere else.
export async function announceOrder(env, order) {
  const site = new URL(order.link).origin;
  await Promise.allSettled([
    (async () => {
      const fresh = await env.DB.prepare('SELECT COUNT(*) AS n FROM orders WHERE status = ?').bind(SITE.statuses[0]).first('n');
      await pushAll(env, (lang) => ({ title: lang === 'en' ? `New order ${order.no}` : `طلب جديد ${order.no}`, body: order.brief[lang] || order.brief.ar, tag: order.no, no: order.no, fresh }), site);
    })(),
    alertOrder(env, `طلب جديد ${order.no}\n${order.brief.ar}${order.lines ? `\n\n${order.lines}` : ''}\n\n${order.link}`),
    (async () => { const mail = await mailOf(env); if (!mail.ready || !mail.orders || !mail.owner) return; await limit(env, 'mail:orders', 50, 86400); await sendOrderNotice(env, mail, { no: order.no, title: 'طلب جديد', facts: order.facts, link: order.link }); })(),
  ]);
}
