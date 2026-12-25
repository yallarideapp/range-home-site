// Money and order rules, shared by the storefront, the admin and the tests.
// Money is kept as whole fils (1 JD = 1000 fils) so sums never drift.
export const MAX_QTY = 20;
export const MAX_LINES = 30;

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const latinDigits = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => AR_DIGITS.indexOf(d));

// "3.95" / "٣٫٩٥" -> 3950. '' or null -> null. Anything else -> NaN.
export function toFils(value) {
  if (value === null || value === undefined) return null;
  const s = latinDigits(value).trim().replace(/[,٫]/g, '.');
  if (s === '') return null;
  if (!/^\d{1,6}(\.\d{1,3})?$/.test(s)) return NaN;
  const [whole, part = ''] = s.split('.');
  return Number(whole) * 1000 + Number((part + '000').slice(0, 3));
}

// 3950 -> "3.95", 1475 -> "1.475"
export function jd(fils) {
  const whole = Math.floor(fils / 1000);
  const part = String(fils % 1000).padStart(3, '0');
  return `${whole}.${part.endsWith('0') ? part.slice(0, 2) : part}`;
}
export const money = (fils, lang) => (lang === 'ar' ? `${jd(fils)} د.أ` : `JD ${jd(fils)}`);

export const priced = (p) => Number.isInteger(p.price) && p.price > 0;
export const hasOffer = (p) => priced(p) && Number.isInteger(p.offer) && p.offer > 0 && p.offer < p.price;
export const unitPrice = (p) => (hasOffer(p) ? p.offer : p.price);
export const saving = (p) => (hasOffer(p) ? p.price - p.offer : 0);
export const savingPct = (p) => (hasOffer(p) ? Math.round((1 - p.offer / p.price) * 100) : 0);
export const canBuy = (p) => priced(p) && !p.hidden && !p.soldOut;

// Stock: a whole number the shop types. No number means it is not counted; 0 means out of stock.
// A product may come in options (sizes, colours), each with its own price, offer and stock. The
// product then carries the price of its cheapest option that can be bought, so cards, sorting and
// the offers list need to know nothing about options.
export const hasOptions = (p) => Array.isArray(p?.options) && p.options.length > 0;
export function syncProduct(p) {
  if (hasOptions(p)) {
    delete p.stock;
    const sold = p.options.filter(priced);
    const inStock = sold.filter((o) => o.stock !== 0);
    const [first] = (inStock.length ? inStock : sold).slice().sort((a, b) => unitPrice(a) - unitPrice(b));
    p.price = first ? first.price : null; p.offer = first && hasOffer(first) ? first.offer : null;
  }
  if (hasOptions(p) ? p.options.every((o) => o.stock === 0) : p.stock === 0) p.soldOut = true; else delete p.soldOut;
  return p;
}
// The product as one option sells it; the product itself when it has none; null when the option is gone.
export function asSold(p, opt = '') {
  if (!hasOptions(p)) return opt ? null : p;
  const o = p.options.find((x) => x.id === opt);
  if (!o) return null;
  const one = { ...p, price: o.price, offer: o.offer, opt: o.id, optAr: o.ar, optEn: o.en };
  delete one.options; delete one.stock; delete one.soldOut;
  if (Number.isInteger(o.stock)) one.stock = o.stock;
  return syncProduct(one);
}
export const maxQty = (p) => (Number.isInteger(p.stock) ? Math.min(MAX_QTY, p.stock) : MAX_QTY);
// Options at different prices: cards then say "from".
export const manyPrices = (p) => hasOptions(p) && new Set(p.options.filter(priced).map(unitPrice)).size > 1;

export const GOVERNORATES = [
  ['amman', 'عمّان', 'Amman'], ['zarqa', 'الزرقاء', 'Zarqa'], ['irbid', 'إربد', 'Irbid'], ['balqa', 'البلقاء', 'Balqa'],
  ['madaba', 'مادبا', 'Madaba'], ['jerash', 'جرش', 'Jerash'], ['ajloun', 'عجلون', 'Ajloun'], ['mafraq', 'المفرق', 'Mafraq'],
  ['karak', 'الكرك', 'Karak'], ['tafilah', 'الطفيلة', 'Tafilah'], ['maan', 'معان', "Ma'an"], ['aqaba', 'العقبة', 'Aqaba'],
];

// Delivery fee in fils, or null when the shop has not set one (it confirms the fee itself).
export function deliveryFee(settings, fulfil, gov) {
  if (fulfil !== 'delivery') return 0;
  const d = settings.delivery || {};
  const fee = gov === 'amman' ? d.amman : d.other;
  return Number.isInteger(fee) && fee > 0 ? fee : null;
}

// Rebuilds an order from the bag using the current catalogue. Lines that can no longer
// be bought are dropped and reported, so a stale bag never keeps an old price.
export function priceOrder(content, bag, fulfil = 'delivery', gov = '') {
  const byId = new Map(content.products.map((p) => [p.id, p]));
  const lines = [];
  const dropped = [];
  for (const item of (bag || []).slice(0, MAX_LINES)) {
    const base = byId.get(item?.id);
    const p = base && asSold(base, item.opt);
    const asked = Math.floor(Number(item?.qty));
    if (!p || !canBuy(p) || !(asked >= 1)) { dropped.push(item?.id); continue; }
    const qty = Math.min(maxQty(p), asked);
    const unit = unitPrice(p);
    const line = { id: p.id, ar: p.ar, en: p.en, img: p.img, qty, unit, was: hasOffer(p) ? p.price : null, total: unit * qty };
    if (p.opt) Object.assign(line, { opt: p.opt, ar: `${p.ar} (${p.optAr})`, en: `${p.en} (${p.optEn})`, max: maxQty(p) });
    else line.max = maxQty(p);
    lines.push(line);
  }
  const subtotal = lines.reduce((sum, l) => sum + l.total, 0);
  const savings = lines.reduce((sum, l) => sum + (l.was ? (l.was - l.unit) * l.qty : 0), 0);
  const delivery = deliveryFee(content.settings, fulfil, gov);
  return { lines, dropped, subtotal, savings, delivery, total: subtotal + (delivery || 0), count: lines.reduce((n, l) => n + l.qty, 0) };
}

// Jordanian mobile in any common form -> "07XXXXXXXX", or '' when it is not one.
export function normalMobile(value) {
  let s = latinDigits(value).replace(/[\s\-().]/g, '');
  if (s.startsWith('+')) s = s.slice(1);
  if (s.startsWith('00962')) s = s.slice(5);
  else if (s.startsWith('962')) s = s.slice(3);
  if (s.startsWith('7')) s = `0${s}`;
  return /^07[789]\d{7}$/.test(s) ? s : '';
}
