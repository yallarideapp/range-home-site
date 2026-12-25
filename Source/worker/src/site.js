// What is Range Home's own in the server: its names, the look of its emails, and the rules an order must meet.
// The rules themselves are the site's (shared/), so the page and the server can never disagree about a price.
import { Refuse, plain } from './http.js';
import { cleanContent, publicContent, defaultContent, isSiteFile } from '../../shared/content.js';
import { priceOrder, normalMobile, GOVERNORATES, MAX_QTY, MAX_LINES, asSold, canBuy, maxQty, money } from '../../shared/pricing.js';
import { goLive } from '../../shared/live.js';
import { mine } from '../../shared/history.js';

export { mine, normalMobile as mobileOf };

goLive();
export const SITE = {
  en: 'Range Home', ar: 'رينج هوم', prefix: 'RH', cookie: 'rangehome_admin', start: '/admin/',
  email: { back: '#faf7f2', paper: '#ffffff', bar: '#9c1c31', barInk: '#ffffff', ink: '#2a1418', muted: '#6d5f61' },
  statuses: ['new', 'confirmed', 'out', 'delivered', 'cancelled'],
  contentFile: { path: '/content.json', kind: 'json' },
};
export function cleanSite(raw) { if (!isSiteFile(raw)) throw new Refuse(400, 'not-a-site-file'); return cleanContent(raw); }
// Visitors never receive hidden products or how many of each the shop has.
export function forVisitors(content) { const out = publicContent(content); out.products = out.products.filter((p) => !p.hidden); return out; }

export function takeOrder(body, saved) {
  const content = saved || cleanContent(defaultContent());
  if (!content.settings.ordersOn) throw new Refuse(403, 'orders-off');
  const fulfil = body.fulfil === 'pickup' ? 'pickup' : body.fulfil === 'delivery' ? 'delivery' : '';
  if (!fulfil) throw new Refuse(400, 'bad');
  const name = plain(body.name, 80); const mobile = normalMobile(plain(body.mobile, 40)); const address = plain(body.address, 300);
  if (name.length < 3) throw new Refuse(400, 'name');
  if (!mobile) throw new Refuse(400, 'mobile');
  const place = GOVERNORATES.find((g) => g[0] === body.gov);
  const branch = content.settings.branches.find((b) => b.id === body.branch);
  if (fulfil === 'delivery' && !place) throw new Refuse(400, 'gov');
  if (fulfil === 'delivery' && address.length < 5) throw new Refuse(400, 'address');
  if (fulfil === 'pickup' && !branch) throw new Refuse(400, 'branch');

  const bag = body.lines;
  if (!Array.isArray(bag) || !bag.length || bag.length > MAX_LINES) throw new Refuse(400, 'lines');
  const seen = new Set();
  for (const l of bag) {
    const ok = l && typeof l === 'object' && typeof l.id === 'string' && (l.opt === undefined || typeof l.opt === 'string') && Number.isInteger(l.qty) && l.qty >= 1 && l.qty <= MAX_QTY;
    if (!ok || seen.has(`${l.id} ${l.opt || ''}`)) throw new Refuse(400, 'lines');
    seen.add(`${l.id} ${l.opt || ''}`);
    const base = content.products.find((p) => p.id === l.id);
    const p = base && asSold(base, l.opt || '');
    if (!p || !canBuy(p)) throw new Refuse(409, 'not-available', { id: l.id.slice(0, 64) });
    if (l.qty > maxQty(p)) throw new Refuse(409, 'few-left', { id: l.id });
  }
  const o = priceOrder(content, bag.map(({ id, opt, qty }) => ({ id, opt, qty })), fulfil, place ? place[0] : '');
  if (body.total !== o.total) throw new Refuse(409, 'price-changed');

  const pieces = { ar: o.count === 1 ? 'قطعة واحدة' : o.count === 2 ? 'قطعتان' : `${o.count} ${o.count <= 10 ? 'قطع' : 'قطعة'}`, en: o.count === 1 ? '1 piece' : `${o.count} pieces` };
  const how = fulfil === 'pickup' ? { ar: `استلام من ${branch.ar}`, en: `pickup, ${branch.en}` } : { ar: `توصيل${o.delivery ? '' : ' (الأجرة لم تُحدَّد)'}`, en: `delivery${o.delivery ? '' : ' (fee not set)'}` };
  const lines = o.lines.map((l) => `• ${l.qty} × ${l.ar} = ${money(l.total, 'ar')}`).join('\n');
  return {
    name, mobile, total: o.total,
    data: {
      fulfil, branch: fulfil === 'pickup' ? branch.id : '', gov: fulfil === 'delivery' ? place[0] : '', address: fulfil === 'delivery' ? address : '', notes: plain(body.notes, 400), consent: true,
      lines: o.lines.map(({ id, opt, ar, en, qty, unit, total }) => ({ id, ...(opt ? { opt } : {}), ar, en, qty, unit, total })), subtotal: o.subtotal, savings: o.savings, delivery: o.delivery,
    },
    brief: { ar: `${pieces.ar} · ${money(o.total, 'ar')} · ${how.ar}`, en: `${pieces.en} · ${money(o.total, 'en')} · ${how.en}` },
    lines,
    facts: [['الاسم', name], ['الموبايل', mobile], ['الاستلام', fulfil === 'pickup' ? how.ar : `توصيل، ${place[1]}، ${address}`], ['ملاحظات', plain(body.notes, 400)], ['المنتجات', `\n${lines}`], ['أجرة التوصيل', fulfil === 'pickup' ? '' : o.delivery ? money(o.delivery, 'ar') : 'لم تُحدَّد بعد'], ['الإجمالي', money(o.total, 'ar')]],
  };
}
