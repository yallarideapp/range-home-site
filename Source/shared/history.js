// How an order reads in the shopper's own list, on the server and in the browser-only copies.
import { money } from './pricing.js';

export const mine = (o) => ({
  sum: [money(o.total, 'ar'), money(o.total, 'en')],
  lines: ['ar', 'en'].map((lang) => o.lines.map((l) => `${l.qty} × ${l[lang] || l.ar} — ${money(l.total, lang)}`)),
});
export const STATUS_WORDS = { new: ['وصل المتجر', 'Received'], confirmed: ['مؤكَّد', 'Confirmed'], out: ['في الطريق', 'On the way'], delivered: ['تم التسليم', 'Delivered'], cancelled: ['ملغى', 'Cancelled'] };
