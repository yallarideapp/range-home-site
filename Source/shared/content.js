// The one description of what the site's content is. The storefront, the admin
// (save, import) and the tests all pass content through cleanContent().
import { CATEGORIES, PRODUCTS, ARRIVALS, HERO } from './catalog.js';
import { SETTINGS } from './settings.js';
import { TEXT } from './site-text.js';
import { syncProduct } from './pricing.js';
import { THEME, CORNERS, TEXT_SIZES, hexOk, themeProblem } from './theme.js';
import { cleanTracking } from './tracking.js';
import { dayOk } from './campaign.js';

export const LIMITS = { products: 400, categories: 16, arrivals: 24, branches: 6, hero: 6, options: 12, specs: 12, stock: 9999, photoBytes: 400000 };
const clone = (v) => JSON.parse(JSON.stringify(v));
// The top banner was three still pictures at first (HERO_FIRST) and is now a moving row of up to six.
// heroRev says which of the two a saved file was made for.
const HERO_FIRST = ['oval-wooden-board-handle', 'teapot-warmer-stainless', 'ceramic-coffee-cups-saucers-4'];
export const HERO_REV = 2;
export const defaultContent = () => ({ v: 1, categories: clone(CATEGORIES), products: clone(PRODUCTS), arrivals: clone(ARRIVALS), hero: [...HERO], heroRev: HERO_REV, settings: clone(SETTINGS), text: {} });

const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max) : '');
const fils = (v) => (Number.isInteger(v) && v > 0 && v <= 999999000 ? v : null);
const count = (v) => (Number.isInteger(v) && v >= 0 && v <= LIMITS.stock ? v : null);
const idOk = (v) => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(v);
export const httpsUrl = (v) => { const s = str(v, 300); try { const u = new URL(s); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
// A photo is a file shipped with the site, a picture uploaded in the admin (kept inside the content), or on
// the live site a picture kept by the server.
export const imageOk = (v) => typeof v === 'string' && (/^assets\/[a-z0-9/_-]+\.(webp|jpg|png)$/.test(v) || /^api\/photo\/[a-f0-9]{32}$/.test(v) || (/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= LIMITS.photoBytes));
export const postCode = (v) => { const s = str(v, 200); const m = s.match(/instagram\.com\/(?:[^/]+\/)?(?:p|reel)\/([A-Za-z0-9_-]{5,20})/); if (m) return m[1]; return /^[A-Za-z0-9_-]{5,20}$/.test(s) ? s : ''; };
export const postUrl = (code) => (code ? `https://www.instagram.com/p/${code}/` : '');

// A site file is what the admin saves or downloads. Anything else is not read at all.
export const isSiteFile = (raw) => !!raw && typeof raw === 'object' && !Array.isArray(raw) && raw.v === 1 && Array.isArray(raw.products) && Array.isArray(raw.categories) && !!raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings);

export function cleanContent(raw) {
  const base = defaultContent();
  if (!isSiteFile(raw)) return base;
  const out = { v: 1 };

  const cats = [];
  for (const c of Array.isArray(raw.categories) ? raw.categories.slice(0, LIMITS.categories) : []) {
    if (!c || !idOk(c.id) || cats.some((x) => x.id === c.id)) continue;
    const ar = str(c.ar, 60), en = str(c.en, 60);
    if (!ar && !en) continue;
    cats.push({ id: c.id, ar: ar || en, en: en || ar, img: imageOk(c.img) || idOk(c.img) ? c.img : '' });
  }
  out.categories = cats.length ? cats : base.categories;

  const products = [];
  for (const p of Array.isArray(raw.products) ? raw.products.slice(0, LIMITS.products) : []) {
    if (!p || !idOk(p.id) || products.some((x) => x.id === p.id)) continue;
    const ar = str(p.ar, 120), en = str(p.en, 120);
    if (!ar && !en) continue;
    const price = fils(p.price);
    const offer = price && fils(p.offer) && p.offer < price ? p.offer : null;
    const item = { id: p.id, cat: out.categories.some((c) => c.id === p.cat) ? p.cat : out.categories[0].id, ar: ar || en, en: en || ar, price, offer, img: imageOk(p.img) ? p.img : '', post: postCode(p.post), date: /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : '' };
    const brand = str(p.brand, 40); if (brand) item.brand = brand;
    const noteAr = str(p.noteAr, 600), noteEn = str(p.noteEn, 600);
    if (noteAr) item.noteAr = noteAr; if (noteEn) item.noteEn = noteEn;
    for (const flag of ['hidden', 'isNew']) if (p[flag] === true) item[flag] = true;
    // Files saved before stock was counted only said "out of stock".
    const stock = p.soldOut === true && !Number.isInteger(p.stock) && !Array.isArray(p.options) ? 0 : count(p.stock);
    if (stock !== null) item.stock = stock;
    const options = [];
    for (const o of Array.isArray(p.options) ? p.options.slice(0, LIMITS.options) : []) {
      if (!o || !idOk(o.id) || options.some((x) => x.id === o.id)) continue;
      const oAr = str(o.ar, 60), oEn = str(o.en, 60);
      if (!oAr && !oEn) continue;
      const oPrice = fils(o.price);
      const one = { id: o.id, ar: oAr || oEn, en: oEn || oAr, price: oPrice, offer: oPrice && fils(o.offer) && o.offer < oPrice ? o.offer : null };
      if (count(o.stock) !== null) one.stock = o.stock;
      options.push(one);
    }
    if (options.length) item.options = options;
    const specs = (Array.isArray(p.specs) ? p.specs.slice(0, LIMITS.specs) : []).filter(Boolean).map((x) => ({ ar: str(x.ar, 60) || str(x.en, 60), en: str(x.en, 60) || str(x.ar, 60), valueAr: str(x.valueAr, 160) || str(x.valueEn, 160), valueEn: str(x.valueEn, 160) || str(x.valueAr, 160) })).filter((x) => x.ar && x.valueAr);
    if (specs.length) item.specs = specs;
    products.push(syncProduct(item));
  }
  out.products = products;

  out.arrivals = (Array.isArray(raw.arrivals) ? raw.arrivals.slice(0, LIMITS.arrivals) : []).filter((a) => a && imageOk(a.img)).map((a) => ({ img: a.img, post: postCode(a.post), date: /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : '' }));
  // A file saved while the banner still held the three pictures it shipped with gets the six that ship now.
  let hero = Array.isArray(raw.hero) ? raw.hero : [];
  if (raw.heroRev !== HERO_REV && hero.length === HERO_FIRST.length && HERO_FIRST.every((id, i) => hero[i] === id)) hero = HERO;
  // Each place holds a product, or an uploaded picture that may lead to a product.
  const showable = (id) => products.some((p) => p.id === id && !p.hidden);
  out.hero = hero.filter((h, i) => (typeof h === 'string' ? showable(h) && hero.indexOf(h) === i : !!h && imageOk(h.img))).map((h) => (typeof h === 'string' ? h : { img: h.img, id: showable(h.id) ? h.id : '' })).slice(0, LIMITS.hero);
  out.heroRev = HERO_REV;

  const s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  const d = base.settings;
  const digits = (v, max) => str(String(v ?? ''), 40).replace(/[^\d]/g, '').slice(0, max);
  const two = (v, max) => ({ ar: str(v?.ar, max), en: str(v?.en, max) });
  const branches = (Array.isArray(s.branches) ? s.branches.slice(0, LIMITS.branches) : []).filter((b) => b && idOk(b.id) && (str(b.ar, 80) || str(b.en, 80))).map((b) => ({ id: b.id, ar: str(b.ar, 80) || str(b.en, 80), en: str(b.en, 80) || str(b.ar, 80), addrAr: str(b.addrAr, 200), addrEn: str(b.addrEn, 200), map: httpsUrl(b.map), phone: digits(b.phone, 15), hoursAr: str(b.hoursAr, 200), hoursEn: str(b.hoursEn, 200) }));
  const shownBranches = branches.length ? branches : d.branches;
  const cam = s.campaign && typeof s.campaign === 'object' ? s.campaign : {};
  const theme = { ...THEME, ...Object.fromEntries(['brand', 'bg', 'ink', 'card'].filter((k) => hexOk(s.theme?.[k])).map((k) => [k, s.theme[k].toLowerCase()])) };
  if (themeProblem(theme)) for (const k of ['brand', 'bg', 'ink', 'card']) theme[k] = THEME[k];
  if (Object.keys(CORNERS).includes(s.theme?.corners)) theme.corners = s.theme.corners;
  if (Object.keys(TEXT_SIZES).includes(s.theme?.text)) theme.text = s.theme.text;
  if (imageOk(s.theme?.logo)) theme.logo = s.theme.logo;
  out.settings = {
    // Orders are sent to the WhatsApp number, so the site is never left without one.
    phone: digits(s.phone, 15).length >= 6 ? digits(s.phone, 15) : d.phone, whatsapp: digits(s.whatsapp, 15).length >= 9 ? digits(s.whatsapp, 15) : d.whatsapp, instagram: httpsUrl(s.instagram), facebook: httpsUrl(s.facebook), followers: str(s.followers, 12),
    hours: two(s.hours, 200), branches: shownBranches,
    delivery: { amman: fils(s.delivery?.amman), other: fils(s.delivery?.other) },
    concept: s.concept !== false, adminLink: s.adminLink !== false, ordersOn: s.ordersOn !== false,
    announce: { on: s.announce?.on === true, ...two(s.announce, 160) },
    feature: { on: s.feature?.on !== false, cat: out.categories.some((c) => c.id === s.feature?.cat) ? s.feature.cat : (out.categories.some((c) => c.id === d.feature.cat) ? d.feature.cat : out.categories[0].id) },
    campaign: { on: cam.on === true, ...two(cam, 80), start: dayOk(cam.start) ? cam.start : '', end: dayOk(cam.end) ? cam.end : '', minimum: fils(cam.minimum), branch: shownBranches.some((b) => b.id === cam.branch) ? cam.branch : '', approval: str(cam.approval, 60), rulesAr: str(cam.rulesAr, 1500), rulesEn: str(cam.rulesEn, 1500) },
    motion: { doors: s.motion?.doors !== false, banner: s.motion?.banner !== false },
    theme, tracking: cleanTracking(s.tracking),
  };

  // Text overrides are kept sparse: only keys that exist and differ from the shipped text.
  out.text = {};
  if (raw.text && typeof raw.text === 'object') {
    for (const key of Object.keys(TEXT)) {
      const o = raw.text[key]; if (!o || typeof o !== 'object') continue;
      const keep = {};
      for (const [lang, i] of [['ar', 0], ['en', 1]]) { const v = str(o[lang], 600); if (v && v !== TEXT[key][i]) keep[lang] = v; }
      if (Object.keys(keep).length) out.text[key] = keep;
    }
  }
  return out;
}

// The file for the hosting folder can be read by anyone, so it says what is out of stock but not how
// many of each product the shop has. The backup file keeps the numbers.
export function publicContent(content) {
  const out = clone(content);
  for (const p of out.products) for (const x of [p, ...(p.options || [])]) if (x.stock > 0) delete x.stock;
  return out;
}
export const shown = (content) => content.products.filter((p) => !p.hidden);
// The pictures of the top banner: the shop's choice, or (when it chose none) the first products.
export function heroItems(content) {
  const find = (id) => content.products.find((p) => p.id === id && !p.hidden);
  const picked = content.hero.map((h) => { if (typeof h === 'string') return find(h); const p = h.id && find(h.id); return p ? { ...p, img: h.img } : { id: '', img: h.img, ar: '', en: '', price: null }; }).filter(Boolean);
  return (picked.length ? picked : shown(content).filter((p) => p.img)).slice(0, LIMITS.hero);
}
export const categoryImage = (content, cat) => {
  if (imageOk(cat.img)) return cat.img;
  const pick = content.products.find((p) => p.id === cat.img && p.img) || content.products.find((p) => p.cat === cat.id && !p.hidden && p.img);
  return pick ? pick.img : '';
};
// Brands named on the shown products, for the trademark notice.
export const brandsOf = (content) => [...new Set(shown(content).map((p) => p.brand).filter(Boolean))];
