// Range Home storefront. One page, hash routes, Arabic and English.
import { defaultContent, shown, categoryImage, heroItems, brandsOf, postUrl } from '../../shared/content.js';
import { money, hasOffer, unitPrice, priced, canBuy, saving, savingPct, priceOrder, GOVERNORATES, normalMobile, MAX_LINES, latinDigits, hasOptions, asSold, maxQty, manyPrices } from '../../shared/pricing.js';
import { textOf, fill } from '../../shared/site-text.js';
import { showPos } from '../../shared/show.js';
import { privacyFor, TERMS, LAST_UPDATED, trademarkNotice } from '../../shared/legal.js';
import { themeVars } from '../../shared/theme.js';
import { campaignState } from '../../shared/campaign.js';
import { db, loadContent, newOrderNo, newToken, sendOrder } from './store.js';
import { goLive } from '../../shared/live.js';
import { icon, logoMark, wordmark, logoTile } from './icons.js';
import { SPLASH_NAME } from './splash.js';
import { sendAlert } from './order-alerts.js';
import { createMeasurement } from './measurement.js';
import { mine, STATUS_WORDS } from '../../shared/history.js';
import './shopper/shopper-rules.js';
import './shopper/shopper.js';
import { WHOLE } from '../../shared/whole.js';

// Accounts: on the live site they are the server's, in the other copies they stay in this browser.
if (__MODE__ === 'live') require('./shopper/shopper-live.js'); else require('./shopper/shopper-demo.js');

const MODE = __MODE__; // 'site' (hosted files), 'demo' (portable folder) or 'live' (with its server)
const LIVE = MODE === 'live';
if (LIVE) goLive();
let unreachable = false; // live only: the shop's current prices could not be loaded
let sending = null;      // live only: the order on its way, kept so that a second try is the same order
const app = document.getElementById('app');
let content = defaultContent();
let lang = db.get('lang', 'ar') === 'en' ? 'en' : 'ar';
let bag = [];
let saved = [];
let route = { name: 'home', param: '', q: {} };
let pageQty = 1;
let pageOpt = '';      // the option (size, colour) picked on the product page
let form = { fulfil: 'delivery' };
let formErrors = {};
let menuOpen = false;
let toastTimer = 0;
// The moving row of pictures at the top of the home page.
let showAt = 0;         // which picture stands in the middle
let showPaused = false; // the visitor pressed pause
let showSeen = false;   // the opening rise plays once
let showWatch = null;   // stops the motion while the row is scrolled out of view

// ---------- opening screen ----------
// index.html carries it (built from splash.js), so it shows before any script runs, and boot.js
// hides it when the browser's back button brings someone back. The doors open once the shop and the
// first pictures are ready and someone has had time to see them closed, or at once on a tap or a key.
const splashEl = document.getElementById('splash');
let splashLeave = () => {};
let splashOpen = () => {}; // opens the doors at once
const splashDone = new Promise((done) => {
  if (!splashEl || document.documentElement.classList.contains('splash-seen')) { splashEl?.remove(); done(); return; }
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let gone = false;
  splashEl.classList.add('is-live'); // from here the script decides when it leaves, not the stylesheet
  const leave = () => {
    if (gone) return;
    gone = true;
    splashEl.classList.add('is-out');
    document.removeEventListener('keydown', leave);
    done();
    setTimeout(() => splashEl.remove(), calm ? 500 : 1100); // the doors take a second to open
  };
  splashOpen = leave;
  // In a tab opened in the background the doors wait, closed, until someone looks at it.
  const seen = new Promise((yes) => {
    if (!document.hidden) { yes(); return; }
    document.addEventListener('visibilitychange', function look() { if (!document.hidden) { document.removeEventListener('visibilitychange', look); yes(); } });
  });
  // Counted from the moment the whole page has loaded: until then a phone, or an app that shows
  // the site inside itself, can still be covering it. Five seconds at most on a slow connection.
  const loaded = new Promise((yes) => { if (document.readyState === 'complete') yes(); else window.addEventListener('load', yes, { once: true }); });
  const wait = (time) => new Promise((yes) => setTimeout(yes, time));
  const ready = new Promise((yes) => { splashLeave = yes; });
  Promise.race([Promise.all([ready, loaded.then(() => wait(1500))]), wait(5000)])
    .then(() => (document.hidden ? seen.then(() => wait(900)) : null)).then(leave);
  splashEl.addEventListener('pointerdown', () => {
    leave();
    // The tap that opens the doors must not also press what is behind them.
    const swallow = (event) => { event.preventDefault(); event.stopPropagation(); };
    document.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => document.removeEventListener('click', swallow, { capture: true }), 700);
  });
  document.addEventListener('keydown', leave);
});

// ---------- small helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const raw = (key, values) => fill(textOf(content, key, lang), values || {});
const t = (key, values) => esc(raw(key, values));
// "3 products", "3 days": Arabic changes the word with the number, so the count picks its sentence.
function countText(n, what = 'count') {
  let form = 'other';
  if (n === 0) form = 'zero';
  else if (lang === 'ar') { try { form = new Intl.PluralRules('ar').select(n); } catch { form = n === 1 ? 'one' : n === 2 ? 'two' : n % 100 >= 3 && n % 100 <= 10 ? 'few' : n % 100 >= 11 ? 'many' : 'other'; } }
  else if (n === 1) form = 'one';
  return t(`${what}.${form}`, { n });
}
const nm = (o) => (lang === 'ar' ? o.ar : o.en) || o.ar || o.en || '';
const price = (fils) => `<bdi>${esc(money(fils, lang))}</bdi>`;
const ltr = (s) => `<bdi dir="ltr">${esc(s)}</bdi>`;
const S = () => content.settings;
const waLink = (text) => `https://wa.me/${S().whatsapp}?text=${encodeURIComponent(text)}`;
const telLink = () => `tel:+${S().whatsapp || S().phone}`;
const phoneText = (phone = S().phone) => phone.replace(/^(\d{3})(\d{3})(\d+)$/, '$1 $2 $3');
const ext = 'target="_blank" rel="noopener"';
const dateText = (iso) => { try { return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)); } catch { return iso; } };
const product = (id) => content.products.find((p) => p.id === id && !p.hidden);
const category = (id) => content.categories.find((c) => c.id === id);
const whole = (s) => (typeof s === 'string' && s.startsWith('assets/products/') && route?.name !== 'home' && WHOLE.has(s.slice(16)) ? `assets/whole/${s.slice(16)}` : s); // the photo as the shop posted it, on every page but the home page
const img = (src, alt, cls = '') => (src ? `<img class="${cls}" src="${esc(whole(src))}" alt="${esc(alt)}" width="600" height="600" loading="lazy" decoding="async">` : `<span class="noimg ${cls}">${mark(56)}</span>`);
// The store's mark: its own logo as drawn in icons.js, or the picture uploaded in the admin.
const mark = (size) => (S().theme.logo ? `<img class="logo-mark" src="${esc(S().theme.logo)}" alt="" width="${size}" height="${size}">` : logoMark(size));
const bagCount = () => bag.reduce((n, l) => n + l.qty, 0);
const fold = (s) => latinDigits(String(s || '')).toLowerCase().replace(/[\u064b-\u065f\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

// A bag line names a product and, for a product with sizes or colours, the option.
const sold = (l) => { const p = product(l.id); return p ? asSold(p, l.opt || '') : null; };
const bagLine = (l, qty) => (l.opt ? { id: l.id, opt: l.opt, qty } : { id: l.id, qty });
const sameLine = (l, id, opt) => l.id === id && (l.opt || '') === (opt || '');

function loadLocal() {
  const b = db.get('bag', []);
  bag = (Array.isArray(b) ? b : []).filter((l) => l && typeof l.id === 'string' && Number.isInteger(l.qty) && l.qty > 0).slice(0, MAX_LINES);
  const s = db.get('saved', []);
  saved = (Array.isArray(s) ? s : []).filter((id) => typeof id === 'string').slice(0, 200);
}
function tidyBag() {
  const before = bag.length;
  bag = bag.map((l) => { const p = sold(l); return p && canBuy(p) ? bagLine(l, Math.min(maxQty(p), l.qty)) : null; }).filter(Boolean);
  if (bag.length !== before) db.set('bag', bag);
  return before !== bag.length;
}

// ---------- routes ----------
function parseRoute() {
  const hash = location.hash.replace(/^#\/?/, '');
  const cut = hash.indexOf('?');
  const path = cut < 0 ? hash : hash.slice(0, cut);
  const q = {};
  if (cut >= 0) for (const [k, v] of new URLSearchParams(hash.slice(cut + 1))) q[k] = v;
  let parts = [];
  try { parts = path.split('/').filter(Boolean).map(decodeURIComponent); } catch { parts = []; }
  return { name: parts[0] || 'home', param: parts[1] || '', q };
}
const shopHash = ({ cat = '', q = '', sort = '', offers = '' }, base = 'shop') => {
  const query = new URLSearchParams();
  if (q) query.set('q', q);
  if (sort && sort !== 'featured') query.set('sort', sort);
  if (offers) query.set('offers', '1');
  const tail = query.toString();
  return `#/${base}${cat ? `/${encodeURIComponent(cat)}` : ''}${tail ? `?${tail}` : ''}`;
};

// ---------- shared pieces ----------
function priceBlock(p, big = false) {
  if (!priced(p)) return `<span class="price-ask">${t('card.noprice')}</span>`;
  const from = !big && manyPrices(p) ? `<span class="price-from">${t('card.from')}</span>` : '';
  if (!hasOffer(p)) return `${from}<strong class="price-now">${price(p.price)}</strong>`;
  return `${from}<strong class="price-now is-offer">${price(p.offer)}</strong><s class="price-was">${price(p.price)}</s>${big ? `<span class="price-save">${t('product.youSave', { amount: money(saving(p), lang) })}</span>` : ''}`;
}
function buyButton(p, cls = 'card-buy') {
  if (p.soldOut) return `<button class="btn btn-soft ${cls}" type="button" disabled>${t('card.soldout')}</button>`;
  if (!priced(p)) return `<a class="btn btn-wa ${cls}" href="${esc(waLink(raw('wa.askPrice', { name: p.ar })))}" ${ext}>${icon('whatsapp')}<span>${t('card.ask')}</span></a>`;
  if (hasOptions(p)) return `<a class="btn btn-brand ${cls}" href="#/p/${esc(p.id)}"><span>${t('card.choose')}</span></a>`;
  return `<button class="btn btn-brand ${cls}" type="button" data-act="add" data-id="${esc(p.id)}">${icon('bag')}<span>${t('card.add')}</span></button>`;
}
function heart(p) {
  const on = saved.includes(p.id);
  return `<button class="heart${on ? ' is-on' : ''}" type="button" data-act="save" data-id="${esc(p.id)}" aria-pressed="${on}" aria-label="${t(on ? 'card.unsave' : 'card.save')}">${icon('heart')}</button>`;
}
function card(p) {
  const badge = p.soldOut ? '' : hasOffer(p) ? `<span class="badge badge-offer"><bdi dir="ltr">-${savingPct(p)}%</bdi></span>` : p.isNew ? `<span class="badge badge-new">${t('card.new')}</span>` : '';
  const cat = category(p.cat);
  return `<article class="card${p.soldOut ? ' is-out' : ''}">
    <a class="card-media" href="#/p/${esc(p.id)}" tabindex="-1" aria-hidden="true">${img(p.img, '')}${badge}</a>
    ${heart(p)}
    <div class="card-body">
      <p class="card-cat">${esc(p.brand || (cat ? nm(cat) : ''))}</p>
      <h3 class="card-name"><a href="#/p/${esc(p.id)}" dir="auto">${esc(nm(p))}</a></h3>
      <div class="card-price">${priceBlock(p)}</div>
      ${buyButton(p)}
    </div>
  </article>`;
}
const grid = (list) => `<div class="grid">${list.map(card).join('')}</div>`;
const sectionHead = (title, text = '', more = '') => `<div class="sec-head"><div><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}</div>${more}</div>`;
const empty = (title, text, action = '') => `<div class="empty">${mark(54)}<h2>${title}</h2><p>${text}</p>${action}</div>`;

// The way into the admin panel, in sight on every page until the owner hides it (Settings). The small
// link in the footer always stays.
const adminLink = (cls) => (S().adminLink ? `<a class="${cls}" href="admin/index.html">${icon('settings')}<span>${t('footer.admin')}</span></a>` : '');
function header() {
  const links = [['home', '#/', 'nav.home'], ['shop', '#/shop', 'nav.shop'], ['offers', '#/offers', 'nav.offers'], ['branches', '#/branches', 'nav.branches']];
  const on = (name) => (route.name === name || (name === 'shop' && route.name === 'p') ? ' aria-current="page"' : '');
  const s = S();
  const note = (s.concept ? `<div class="concept-bar" role="note"><span class="bar-long">${t('concept.bar')}</span><span class="bar-short">${t('concept.short')}</span></div>` : '')
    + (unreachable ? `<div class="announce-bar is-warn" role="alert">${esc(LIVE_SAYS.unreachable[lang === 'ar' ? 0 : 1])} <button type="button" data-act="reload">${esc(LIVE_SAYS.reload[lang === 'ar' ? 0 : 1])}</button></div>` : '');
  return `${note || s.adminLink ? `<div class="strip">${note}${adminLink('strip-admin')}</div>` : ''}
  ${s.announce.on && nm(s.announce) ? `<div class="announce-bar">${esc(nm(s.announce))}</div>` : ''}
  <header class="top">
    <div class="wrap top-in">
      <div class="top-tools top-start only-mobile"><button class="icon-btn" type="button" data-act="menu" aria-label="${t('nav.menu')}" aria-expanded="${menuOpen}">${icon('menu')}</button><a class="icon-btn top-search" href="#/shop?focus=1" aria-label="${t('nav.search')}">${icon('search')}</a></div>
      <a class="logo" href="#/" aria-label="رينج هوم Range Home">${mark(42)}${wordmark('logo-words')}</a>
      <nav class="nav only-desktop" aria-label="${t('nav.menu')}">${links.map(([name, href, key]) => `<a href="${href}"${on(name)}>${t(key)}</a>`).join('')}</nav>
      <form class="search only-desktop" data-form="search" role="search"><label class="sr" for="hq">${t('nav.search')}</label><input id="hq" name="q" type="search" placeholder="${t('shop.search')}" autocomplete="off">${icon('search')}</form>
      <div class="top-tools">
        ${s.instagram ? `<a class="icon-btn ig-btn" href="${esc(s.instagram)}" ${ext} aria-label="${t('visit.ig')}">${icon('instagram')}</a>` : ''}
        <button class="lang" type="button" data-act="lang" aria-label="${lang === 'ar' ? 'Switch to English' : 'التحويل إلى العربية'}">${lang === 'ar' ? 'EN' : 'ع'}</button>
        <a class="icon-btn only-desktop" href="#/account" aria-label="${shopper.label()}" title="${shopper.label()}"${on('account')}>${icon('user')}</a>
        <a class="icon-btn only-desktop" href="#/saved" aria-label="${t('nav.saved')}"${on('saved')}>${icon('heart')}<b class="count" data-count="saved"${saved.length ? '' : ' hidden'}>${saved.length}</b></a>
        <a class="icon-btn only-desktop" href="#/bag" aria-label="${t('nav.bag')}"${on('bag')}>${icon('bag')}<b class="count" data-count="bag"${bagCount() ? '' : ' hidden'}>${bagCount()}</b></a>
      </div>
    </div>
  </header>
  <div class="drawer${menuOpen ? ' is-open' : ''}" ${menuOpen ? '' : 'hidden'}>
    <button class="drawer-shade" type="button" data-act="menu-close" aria-label="${t('misc.close')}"></button>
    <nav class="drawer-panel" aria-label="${t('nav.menu')}">
      <div class="drawer-head"><span class="logo">${mark(38)}${wordmark('logo-words')}<span class="sr">رينج هوم Range Home</span></span><button class="icon-btn" type="button" data-act="menu-close" aria-label="${t('misc.close')}">${icon('close')}</button></div>
      ${adminLink('drawer-admin')}
      ${links.map(([name, href, key]) => `<a href="${href}"${on(name)}>${t(key)}</a>`).join('')}
      <a href="#/saved"${on('saved')}>${t('nav.saved')}</a>
      <a href="#/account"${on('account')}>${shopper.label()}</a>
      <div class="drawer-cats">${content.categories.map((c) => `<a href="#/shop/${esc(c.id)}">${esc(nm(c))}</a>`).join('')}</div>
      <a class="btn btn-wa" href="${esc(waLink(raw('wa.general')))}" ${ext}>${icon('whatsapp')}<span>${t('fact.wa.t')}</span></a>
      ${S().instagram ? `<a class="btn btn-ig" href="${esc(S().instagram)}" ${ext}>${icon('instagram')}<span>${t('home.ig.cta')}</span></a>` : ''}
    </nav>
  </div>`;
}
function dock() {
  const items = [['home', '#/', 'nav.home', 'home'], ['shop', '#/shop', 'nav.shop', 'grid'], ['offers', '#/offers', 'nav.offers', 'tag'], ['saved', '#/saved', 'nav.saved', 'heart'], ['bag', '#/bag', 'nav.bag', 'bag']];
  return `<nav class="dock only-mobile" aria-label="${t('nav.menu')}">${items.map(([name, href, key, ic]) => `<a href="${href}"${route.name === name ? ' aria-current="page"' : ''}>${icon(ic)}${name === 'bag' ? `<b class="count" data-count="bag"${bagCount() ? '' : ' hidden'}>${bagCount()}</b>` : ''}${name === 'saved' ? `<b class="count" data-count="saved"${saved.length ? '' : ' hidden'}>${saved.length}</b>` : ''}<span>${t(key)}</span></a>`).join('')}<a class="dock-wa" href="${esc(waLink(raw('wa.general')))}" ${ext}>${icon('whatsapp')}<span>${t('visit.wa')}</span></a></nav>`;
}
function footer() {
  const s = S();
  return `<footer class="foot">
    <div class="wrap foot-grid">
      <div class="foot-brand"><span class="logo">${mark(46)}${wordmark('logo-words')}<span class="sr">رينج هوم Range Home</span></span><p>${t('footer.about')}</p>
        <div class="social">${s.instagram ? `<a href="${esc(s.instagram)}" ${ext} aria-label="${t('visit.ig')}">${icon('instagram')}</a>` : ''}${s.facebook ? `<a href="${esc(s.facebook)}" ${ext} aria-label="${t('visit.fb')}">${icon('facebook')}</a>` : ''}${s.whatsapp ? `<a href="${esc(waLink(raw('wa.general')))}" ${ext} aria-label="${t('visit.wa')}">${icon('whatsapp')}</a>` : ''}</div></div>
      <div><h3>${t('footer.shop')}</h3><ul>${content.categories.slice(0, 8).map((c) => `<li><a href="#/shop/${esc(c.id)}">${esc(nm(c))}</a></li>`).join('')}</ul></div>
      <div><h3>${t('footer.contact')}</h3><ul>
        ${s.phone ? `<li><a href="${telLink()}">${icon('phone')}${ltr(phoneText())}</a></li>` : ''}
        ${s.branches.map((b) => `<li>${b.map ? `<a href="${esc(b.map)}" ${ext}>${icon('pin')}<span>${esc(nm(b))}</span></a>` : `<span>${esc(nm(b))}</span>`}</li>`).join('')}
        ${s.instagram ? `<li><a href="${esc(s.instagram)}" ${ext}>${icon('instagram')}<bdi dir="ltr">@${esc(igHandle())}</bdi></a></li>` : ''}
        <li><span class="foot-hours">${icon('clock')}<span>${esc(nm(s.hours))}</span></span></li></ul></div>
      <div><h3>${t('footer.legal')}</h3><ul><li><a href="#/privacy">${t('footer.privacy')}</a></li><li><a href="#/terms">${t('footer.terms')}</a></li><li><a href="#/branches">${t('nav.branches')}</a></li>${measure.active() ? `<li><button type="button" data-act="consent-open">${t('consent.open')}</button></li>` : ''}<li><a href="admin/index.html">${t('footer.admin')}</a></li></ul></div>
    </div>
    <div class="wrap foot-end"><p>${esc(trademarkNotice(lang, brandsOf(content)))}</p><p>${t('footer.prices')}</p><p>${t('footer.rights', { year: new Date().getFullYear() })}</p></div>
  </footer>`;
}

// ---------- the moving row of pictures on the home page ----------
// Homeware drawings in white bubbles, rising bubbles, glows and sparkles behind the top banner
// (decoration only). Two bubbles sit in the wide page margins; the others are tied to the words'
// block (copyDeco) so they keep clear of the heading and buttons at every width.
const bubble = (name, n) => `<span class="deco deco-${n}"><span class="deco-b">${icon(name)}</span></span>`;
function heroDeco() {
  const rise = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<i class="r${i}"></i>`).join('');
  return `<div class="hero-deco" aria-hidden="true"><span class="blob blob-1"></span><span class="blob blob-2"></span><span class="rise">${rise}</span><div class="wrap deco-box">${bubble('lamp', 5)}${bubble('vase', 6)}</div></div>`;
}
const copyDeco = () => `<span class="copy-deco" aria-hidden="true">${bubble('teapot', 1)}${bubble('plant', 3)}${bubble('cup', 4)}<span class="deco-spark deco-s1">${icon('sparkle')}</span><span class="deco-spark deco-s2">${icon('sparkle')}</span></span>`;
// The turning stamp beside the pictures: the store's mark with its name around it.
const BADGE_TEXT = `${SPLASH_NAME.en.toUpperCase()} • HOMEWARE • AMMAN • `;
function heroBadge() {
  return `<span class="show-badge" aria-hidden="true"><svg class="show-badge-ring" viewBox="0 0 120 120" focusable="false"><defs><path id="badge-path" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0"/></defs><text direction="ltr"><textPath href="#badge-path" textLength="288" lengthAdjust="spacing">${esc(BADGE_TEXT)}</textPath></text></svg>${mark(28)}</span>
        <span class="show-bub">${icon('pot')}</span><span class="show-spark s1">${icon('sparkle')}</span><span class="show-spark s2">${icon('sparkle')}</span><span class="show-spark s3">${icon('sparkle')}</span>`;
}
function heroShow(items) {
  const n = items.length;
  if (!n) return '';
  if (showAt >= n) showAt = 0;
  const slides = items.map((p, i) => `<a class="slide" href="${p.id ? `#/p/${esc(p.id)}` : '#/shop'}"${nm(p) ? '' : ` aria-label="${t('hero.cta')}"`} draggable="false" data-pos="${showPos(i, showAt, n, 1)}"><span class="slide-in">
        <span class="arch">${p.img ? `<img src="${esc(p.img)}" alt="${esc(nm(p))}" width="600" height="600" decoding="async" draggable="false">` : `<span class="noimg">${mark(56)}</span>`}</span>
        ${hasOffer(p) && !p.soldOut ? `<span class="badge badge-offer"><bdi dir="ltr">-${savingPct(p)}%</bdi></span>` : ''}
        ${nm(p) ? `<span class="arch-tag"><b dir="auto">${esc(nm(p))}</b>${priced(p) ? `<i>${price(unitPrice(p))}</i>` : ''}</span>` : ''}</span></a>`).join('');
  const dots = items.map((p, i) => `<button class="show-dot${i === showAt ? ' is-on' : ''}" type="button" data-act="show-dot" data-i="${i}" aria-label="${esc(nm(p)) || i + 1}"${i === showAt ? ' aria-current="true"' : ''}><i></i></button>`).join('');
  return `<div class="show${showPaused ? ' is-paused' : ''}${showSeen ? '' : ' is-first'}" id="show" role="group" aria-label="${t('hero.show.label')}">
        <div class="show-stage"><span class="show-halo" aria-hidden="true"></span>${slides}${heroBadge()}</div>
        ${n > 1 ? `<div class="show-ctl"><button class="show-btn show-arrow is-prev" type="button" data-act="show-step" data-dir="-1" aria-label="${t('misc.prev')}">${icon('chevron')}</button><div class="show-dots">${dots}</div><button class="show-btn show-arrow" type="button" data-act="show-step" data-dir="1" aria-label="${t('misc.next')}">${icon('chevron')}</button><button class="show-btn show-pause" type="button" data-act="show-pause" aria-label="${t(showPaused ? 'hero.show.play' : 'hero.show.pause')}">${icon(showPaused ? 'play' : 'pause')}</button></div>` : ''}
      </div>`;
}
// Moves the row so that picture `to` stands in the middle. dir is 1 when the row moves on, -1 when it moves back.
function showGo(to, dir) {
  const root = document.getElementById('show');
  if (!root) return;
  const slides = [...root.querySelectorAll('.slide')];
  const n = slides.length;
  if (n < 2) return;
  showAt = ((to % n) + n) % n;
  slides.forEach((el, i) => {
    const from = Number(el.dataset.pos), next = showPos(i, showAt, n, dir);
    if (from === next) return;
    const hiddenBefore = Math.abs(from) === 2, hiddenAfter = Math.abs(next) === 2;
    if (hiddenBefore) {
      // A picture waiting out of sight first goes, unseen, to the side it will come in from.
      const side = hiddenAfter ? Math.sign(next) : next === 0 ? dir : Math.sign(next);
      if (Math.sign(from) !== side) { el.classList.add('is-still'); el.dataset.pos = String(side * 2); void el.offsetWidth; el.classList.remove('is-still'); }
      if (hiddenAfter) return;
    }
    el.dataset.pos = String(next);
  });
  root.querySelectorAll('.show-dot').forEach((dot, i) => { dot.classList.toggle('is-on', i === showAt); if (i === showAt) dot.setAttribute('aria-current', 'true'); else dot.removeAttribute('aria-current'); });
}
// On a phone the row and its controls should end above the floating buttons and the bottom bar.
// The stylesheet works the height out from two measures taken here: where the row starts and how much room those take
// (on a phone that is the bottom bar alone: WhatsApp is one of its buttons, so nothing floats over the page).
function showFit() {
  const root = document.getElementById('show');
  if (!root) return;
  const top = root.getBoundingClientRect().top + window.scrollY; // the row itself, which the opening rise does not move
  let keep = 0;
  for (const el of document.querySelectorAll('.wa-float, .demo-corner, .dock')) { const box = el.getBoundingClientRect(); if (box.height) keep = Math.max(keep, window.innerHeight - box.top); }
  root.style.setProperty('--top', `${Math.round(top)}px`);
  root.style.setProperty('--keep', `${Math.round(keep)}px`);
}
function showSetup() {
  showWatch?.disconnect(); showWatch = null;
  const root = document.getElementById('show');
  if (!root) { splashDone.then(() => document.querySelector('.hero')?.classList.add('is-ready')); return; }
  const stage = root.querySelector('.show-stage');
  showFit();
  // Nothing is shown, and nothing moves, before the first pictures can be drawn.
  const first = [...root.querySelectorAll('.slide')].filter((el) => Math.abs(Number(el.dataset.pos)) < 2).map((el) => el.querySelector('img')).filter(Boolean);
  const hero = root.closest('.hero');
  const ready = () => { if (!root.isConnected) return; root.classList.add('is-ready'); hero?.classList.add('is-ready'); showSeen = true; };
  const pictures = first.every((im) => im.complete) ? null : Promise.race([Promise.all(first.map((im) => (im.decode ? im.decode().catch(() => {}) : null))), new Promise((done) => setTimeout(done, 2500))]);
  Promise.all([pictures, splashDone]).then(ready);
  if (root.querySelectorAll('.slide').length < 2) return;
  // The filling line under the pictures is the clock: when it is full, the row moves on.
  root.addEventListener('animationend', (event) => { if (event.animationName === 'show-fill' && root.isConnected) showGo(showAt + 1, 1); });
  if ('IntersectionObserver' in window) { showWatch = new IntersectionObserver(([entry]) => { root.classList.toggle('is-away', !entry.isIntersecting); hero?.classList.toggle('is-away', !entry.isIntersecting); }, { threshold: 0.2 }); showWatch.observe(root); }
  // A sideways swipe moves the row; an up-and-down one still scrolls the page.
  let x0 = 0, y0 = 0, down = false, swiped = false;
  stage.addEventListener('pointerdown', (event) => { x0 = event.clientX; y0 = event.clientY; down = true; swiped = false; });
  stage.addEventListener('pointerup', (event) => {
    if (!down) return;
    down = false;
    const dx = event.clientX - x0, dy = event.clientY - y0;
    if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    swiped = true;
    const dir = (dx < 0 ? 1 : -1) * (lang === 'ar' ? -1 : 1);
    showGo(showAt + dir, dir);
  });
  stage.addEventListener('pointercancel', () => { down = false; });
  stage.addEventListener('click', (event) => { if (swiped) { event.preventDefault(); swiped = false; } }, true);
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const dir = (event.key === 'ArrowRight' ? 1 : -1) * (lang === 'ar' ? -1 : 1);
    event.preventDefault(); showGo(showAt + dir, dir);
  });
}

// ---------- pages ----------
function homePage() {
  const all = shown(content);
  const s = S();
  const offers = all.filter((p) => hasOffer(p) && !p.soldOut).sort((a, b) => saving(b) - saving(a)).slice(0, 7);
  const featCat = s.feature.on ? category(s.feature.cat) : null;
  const feat = featCat ? all.filter((p) => p.cat === featCat.id).slice(0, 4) : [];
  const facts = [['truck', 'fact.delivery.t', t('fact.delivery.s')], ['parking', 'fact.parking.t', t('fact.parking.s')], ['clock', 'fact.hours.t', t('fact.hours.s')], ['whatsapp', 'fact.wa.t', ltr(phoneText())]];
  return `<section class="hero${showSeen ? ' is-ready' : ''}${showPaused ? ' is-paused' : ''}">${heroDeco()}<div class="wrap hero-in">
      <div class="hero-copy">${copyDeco()}<p class="eyebrow">${t('hero.eyebrow')}</p><h1 tabindex="-1">${t('hero.title')}</h1><p class="lead">${t('hero.text')}</p>
        <div class="hero-btns"><a class="btn btn-brand btn-lg" href="#/shop">${t('hero.cta')}${icon('arrow')}</a><a class="btn btn-line btn-lg" href="#/offers">${t('hero.cta2')}</a></div></div>
      ${heroShow(heroItems(content))}
    </div></section>
    <section class="facts"><div class="wrap facts-in">${facts.map(([ic, key, sub]) => `<div class="fact"><span class="fact-ic">${icon(ic)}</span><div><b>${t(key)}</b><span>${sub}</span></div></div>`).join('')}</div></section>
    ${campaignSection()}
    <section class="sec"><div class="wrap">${sectionHead(t('home.cats.title'))}
      <div class="cats">${content.categories.map((c) => { const n = all.filter((p) => p.cat === c.id).length; return `<a class="cat" href="#/shop/${esc(c.id)}"><span class="cat-img">${img(categoryImage(content, c), '')}</span><b>${esc(nm(c))}</b><i>${countText(n)}</i></a>`; }).join('')}</div></div></section>
    ${offers.length ? priceSection(offers) : ''}
    ${feat.length ? `<section class="sec"><div class="wrap feature"><div class="feature-copy"><p class="eyebrow">${t('home.feature.eyebrow')}</p><h2>${esc(nm(featCat))}</h2><p>${t('home.feature.text')}</p><a class="btn btn-brand" href="#/shop/${esc(featCat.id)}">${t('home.feature.cta')}${icon('arrow')}</a></div><div class="feature-grid">${feat.map(card).join('')}</div></div></section>` : ''}
    ${igSection()}
    <section class="sec"><div class="wrap">${sectionHead(t('home.visit.title'), t('home.visit.text'), `<a class="more" href="#/branches">${t('nav.branches')}${icon('chevron')}</a>`)}${branchCards()}</div></section>`;
}
// The shop's campaign (admin, "Campaign"): its name, how many days are left and its rules.
function campaignSection() {
  const c = S().campaign;
  const now = campaignState(c);
  if (!now) return '';
  const branch = S().branches.find((b) => b.id === c.branch);
  const rules = (lang === 'ar' ? c.rulesAr || c.rulesEn : c.rulesEn || c.rulesAr).split('\n').map((x) => x.trim()).filter(Boolean);
  const facts = [c.minimum ? t('campaign.min', { amount: money(c.minimum, lang) }) : '', branch ? t('campaign.branch', { branch: nm(branch) }) : '', c.approval ? t('campaign.approval', { no: c.approval }) : ''].filter(Boolean);
  const left = now.state === 'last' ? t('campaign.last') : fill(t(`campaign.${now.state}`, {}), { days: countText(now.left, 'days') });
  return `<section class="campaign" id="campaign"><div class="wrap campaign-in"><div class="campaign-main"><p class="campaign-eyebrow">${icon('megaphone')}${t('campaign.eyebrow')}</p><h2>${esc(nm(c))}</h2><p>${t('campaign.dates', { start: dateText(c.start), end: dateText(c.end) })}</p></div>
      <p class="campaign-left">${icon('clock')}<b>${left}</b></p>
      ${facts.length ? `<ul class="campaign-facts">${facts.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}
      ${rules.length ? `<details class="campaign-rules"><summary>${t('campaign.rules')}</summary><ul>${rules.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}</div></section>`;
}
// "The price before and after" on the home page: the biggest saving large, the next six as a price list.
function priceSection(offers) {
  const [top, ...rest] = offers;
  const add = (p, cls) => (hasOptions(p) ? `<a class="${cls}" href="#/p/${esc(p.id)}" aria-label="${t('card.choose')}: ${esc(nm(p))}">${icon('plus')}</a>` : `<button class="${cls}" type="button" data-act="add" data-id="${esc(p.id)}" aria-label="${t('card.add')}: ${esc(nm(p))}">${icon('plus')}</button>`);
  const line = (p) => `<li class="pl-row"><a class="pl-pic" href="#/p/${esc(p.id)}" tabindex="-1" aria-hidden="true">${img(p.img, '')}</a><a class="pl-name" href="#/p/${esc(p.id)}" dir="auto">${esc(nm(p))}</a><span class="pl-dots" aria-hidden="true"></span><span class="pl-price"><s>${price(p.price)}</s><strong>${price(p.offer)}</strong></span>${add(p, 'pl-add')}</li>`;
  return `<section class="sec sec-tint"><div class="wrap prices${rest.length ? '' : ' is-single'}">
      <div class="big"><a class="big-pic" href="#/p/${esc(top.id)}" tabindex="-1" aria-hidden="true">${img(top.img, '')}</a><span class="badge badge-offer badge-lg"><bdi dir="ltr">-${savingPct(top)}%</bdi></span>
        <div class="big-tag"><div><a class="big-name" href="#/p/${esc(top.id)}" dir="auto">${esc(nm(top))}</a><p><s>${price(top.price)}</s><strong>${price(top.offer)}</strong></p></div>${add(top, 'big-add')}</div></div>
      <div class="prices-list">${sectionHead(t('home.offers.title'), t('home.offers.text'), `<a class="more" href="#/offers">${t('home.offers.all')}${icon('chevron')}</a>`)}
        ${rest.length ? `<ul>${rest.map(line).join('')}</ul>` : ''}</div>
    </div></section>`;
}
// The store's Instagram page on the home page: its picture, name, followers, Follow and Message
// buttons, then the latest post photos (each opens its post).
const igHandle = () => (S().instagram.match(/instagram\.com\/([A-Za-z0-9._]+)/) || [])[1] || '';
function igSection() {
  const s = S();
  const handle = igHandle();
  const posts = content.arrivals.slice(0, 12).map((a) => (a.post ? `<a class="arrival" href="${esc(postUrl(a.post))}" ${ext}>${img(a.img, raw('home.new.open'))}<span>${icon('instagram')}<i>${t('home.new.open')}</i></span></a>` : `<span class="arrival">${img(a.img, '')}</span>`)).join('');
  if (!handle && !posts) return '';
  const profile = handle ? `<div class="igp">
        <a class="igp-pic" href="${esc(s.instagram)}" ${ext} aria-label="${t('home.ig.cta')}">${s.theme.logo ? `<img class="logo-tile" src="${esc(s.theme.logo)}" alt="" width="120" height="120">` : logoTile()}</a>
        <div class="igp-info"><p class="igp-handle">${icon('instagram')}<bdi dir="ltr">${esc(handle)}</bdi></p><p class="igp-name">${t('home.ig.name')}</p>${s.followers ? `<p class="igp-stat"><b dir="ltr">${esc(s.followers)}</b> ${t('home.ig.followers')}</p>` : ''}</div>
        <div class="igp-btns"><a class="btn btn-ig" href="${esc(s.instagram)}" ${ext}>${icon('instagram')}<span>${t('home.ig.cta')}</span></a><a class="btn btn-line" href="https://ig.me/m/${esc(handle)}" ${ext}>${icon('send')}<span>${t('home.ig.message')}</span></a></div>
      </div><p class="igp-text">${t('home.ig.text')}</p>` : '';
  return `<section class="sec sec-tint" id="instagram"><div class="wrap">${sectionHead(t('home.ig.title'))}${profile}
      ${posts ? `<div class="ig-feed-head"><h3>${t('home.new.title')}</h3><p>${t('home.new.text')}</p></div><div class="arrivals">${posts}</div>` : ''}</div></section>`;
}
function branchCards() {
  const s = S();
  return `<div class="branches">${s.branches.map((b) => `<article class="branch"><span class="branch-ic">${icon('pin')}</span><h3>${esc(nm(b))}</h3><p>${esc(lang === 'ar' ? b.addrAr : b.addrEn)}</p><p class="branch-hours">${icon('clock')}<span>${esc((lang === 'ar' ? b.hoursAr || b.hoursEn : b.hoursEn || b.hoursAr) || nm(s.hours))}</span></p>${b.phone ? `<p class="branch-hours">${icon('phone')}<a href="tel:${esc(b.phone)}">${ltr(phoneText(b.phone))}</a></p>` : ''}${b.map ? `<a class="btn btn-line" href="${esc(b.map)}" ${ext}>${icon('pin')}<span>${t('visit.map')}</span></a>` : ''}</article>`).join('')}</div>`;
}

function shopList(kind) {
  let list = shown(content);
  const cat = kind === 'shop' ? category(route.param) : null;
  if (kind === 'offers') list = list.filter(hasOffer);
  if (kind === 'saved') list = list.filter((p) => saved.includes(p.id));
  if (cat) list = list.filter((p) => p.cat === cat.id);
  if (route.q.offers && kind === 'shop') list = list.filter(hasOffer);
  const words = fold(route.q.q || '').split(/\s+/).filter(Boolean);
  if (words.length) list = list.filter((p) => { const hay = fold(`${p.ar} ${p.en} ${p.brand || ''}`); return words.every((w) => hay.includes(w)); });
  const sort = route.q.sort || (kind === 'offers' ? 'save' : 'featured');
  const amount = (p) => (priced(p) ? unitPrice(p) : Infinity);
  if (sort === 'low') list = [...list].sort((a, b) => amount(a) - amount(b));
  if (sort === 'high') list = [...list].sort((a, b) => (priced(b) ? unitPrice(b) : -1) - (priced(a) ? unitPrice(a) : -1));
  if (sort === 'new') list = [...list].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (sort === 'save') list = [...list].sort((a, b) => saving(b) - saving(a));
  return { list, cat, sort };
}
function shopResults(kind) {
  const { list } = shopList(kind);
  const filtered = route.q.q || route.q.offers || (kind === 'shop' && route.param);
  if (!list.length) {
    if (kind === 'saved' && !route.q.q) return empty(t('saved.empty.t'), t('saved.empty.s'), `<a class="btn btn-brand" href="#/shop">${t('hero.cta')}</a>`);
    return empty(t('shop.empty.t'), t('shop.empty.s'), filtered ? `<a class="btn btn-line" href="#/${kind}">${t('shop.reset')}</a>` : '');
  }
  return `<p class="count-line" aria-live="polite">${countText(list.length)}</p>${grid(list)}`;
}
function shopPage(kind) {
  const { cat, sort } = shopList(kind);
  const all = shown(content);
  const title = kind === 'offers' ? t('offers.title') : kind === 'saved' ? t('saved.title') : cat ? esc(nm(cat)) : t('shop.title');
  const chip = (id, label, n) => `<a class="chip${(cat ? cat.id : '') === id ? ' is-on' : ''}" href="${shopHash({ cat: id, q: route.q.q, sort: route.q.sort, offers: route.q.offers })}"${(cat ? cat.id : '') === id ? ' aria-current="true"' : ''}>${label}<i>${n}</i></a>`;
  const sorts = ['featured', 'low', 'high', 'new', 'save'];
  return `<section class="page"><div class="wrap">
    <div class="page-head"><h1 tabindex="-1">${title}</h1>${kind === 'offers' ? `<p>${t('offers.text')}</p>` : ''}</div>
    ${kind === 'shop' ? `<div class="chips" role="navigation" aria-label="${t('shop.cats')}">${chip('', t('shop.all'), all.length)}${content.categories.map((c) => chip(c.id, esc(nm(c)), all.filter((p) => p.cat === c.id).length)).join('')}</div>` : ''}
    ${kind === 'saved' && !saved.length ? '' : `<div class="tools">
      <label class="field-search"><span class="sr">${t('nav.search')}</span>${icon('search')}<input id="shop-q" type="search" value="${esc(route.q.q || '')}" placeholder="${t('shop.search')}" autocomplete="off" data-input="q"></label>
      ${kind === 'shop' ? `<label class="toggle"><input type="checkbox" data-input="offers"${route.q.offers ? ' checked' : ''}><span>${t('shop.offersOnly')}</span></label>` : ''}
      <label class="field-sort"><span>${t('shop.sort')}</span><select data-input="sort">${sorts.map((k) => `<option value="${k}"${k === sort ? ' selected' : ''}>${t(`sort.${k}`)}</option>`).join('')}</select></label>
    </div>`}
    <div id="results">${shopResults(kind)}</div>
  </div></section>`;
}

// A product with sizes or colours: the page starts on the first one that can be bought, and the
// price, the photo's badge and the buy button follow the choice.
function pagePick(p) {
  if (!hasOptions(p)) return p;
  if (!p.options.some((o) => o.id === pageOpt)) pageOpt = (p.options.find((o) => canBuy(asSold(p, o.id))) || p.options[0]).id;
  return asSold(p, pageOpt);
}
function optionPicker(p) {
  if (!hasOptions(p)) return '';
  const now = pagePick(p);
  return `<fieldset class="opts"><legend>${t('product.options')}</legend>${p.options.map((o) => { const one = asSold(p, o.id); return `<label class="opt${one.soldOut ? ' is-out' : ''}"><input type="radio" name="opt" value="${esc(o.id)}" data-input="opt"${o.id === now.opt ? ' checked' : ''}><span><b dir="auto">${esc(nm(o))}</b><i>${one.soldOut ? t('card.soldout') : priced(one) ? price(unitPrice(one)) : t('card.noprice')}</i></span></label>`; }).join('')}</fieldset>`;
}
const pageBadge = (p) => (hasOffer(p) && !p.soldOut ? `<span class="badge badge-offer badge-lg"><bdi dir="ltr">-${savingPct(p)}%</bdi></span>` : '');
function pageBuy(base) {
  const p = pagePick(base);
  if (p.soldOut) return `<button class="btn btn-soft btn-lg" type="button" disabled>${t('card.soldout')}</button>`;
  if (!priced(p)) return '';
  pageQty = Math.min(pageQty, maxQty(p));
  return `<div class="qty" role="group" aria-label="${t('product.qty')}"><button type="button" data-act="pq" data-id="${esc(p.id)}" data-d="-1" aria-label="${t('bag.less')}">${icon('minus')}</button><output id="pq" aria-live="polite">${pageQty}</output><button type="button" data-act="pq" data-id="${esc(p.id)}" data-d="1" aria-label="${t('bag.more')}">${icon('plus')}</button></div><button class="btn btn-brand btn-lg grow" type="button" data-act="add" data-id="${esc(p.id)}" data-qty="page">${icon('bag')}<span>${t('card.add')}</span></button>`;
}
function pickOption(id) {
  const p = product(route.param);
  if (!p) return;
  pageOpt = id;
  const one = pagePick(p);
  app.querySelector('.pd-price').innerHTML = priceBlock(one, true);
  const buy = app.querySelector('.pd-buy');
  buy.innerHTML = pageBuy(p); buy.hidden = !buy.innerHTML;
  app.querySelector('.pd-media .badge')?.remove();
  app.querySelector('.pd-media .heart').insertAdjacentHTML('beforebegin', pageBadge(one));
}
function productPage() {
  const p = product(route.param);
  if (!p) return `<section class="page"><div class="wrap">${empty(t('product.missing.t'), t('product.missing.s'), `<a class="btn btn-brand" href="#/shop">${t('nav.shop')}</a>`)}</div></section>`;
  const cat = category(p.cat);
  const related = shown(content).filter((x) => x.cat === p.cat && x.id !== p.id).slice(0, 4);
  const note = lang === 'ar' ? p.noteAr : p.noteEn;
  const buy = pageBuy(p);
  return `<section class="page"><div class="wrap">
    <nav class="crumbs" aria-label="breadcrumb"><a href="#/shop">${t('nav.shop')}</a>${cat ? `${icon('chevron')}<a href="#/shop/${esc(cat.id)}">${esc(nm(cat))}</a>` : ''}</nav>
    <div class="pd">
      <div class="pd-media">${img(p.img, nm(p))}${pageBadge(pagePick(p))}${heart(p)}</div>
      <div class="pd-info">
        ${p.brand ? `<p class="pd-brand">${t('product.brand')}: <b dir="auto">${esc(p.brand)}</b></p>` : ''}
        <h1 tabindex="-1" dir="auto">${esc(nm(p))}</h1>
        <div class="pd-price">${priceBlock(pagePick(p), true)}</div>
        ${optionPicker(p)}
        ${note ? `<p class="pd-note">${esc(note)}</p>` : ''}
        <p class="pd-source">${priced(p) ? (p.date ? t('product.source', { date: dateText(p.date) }) : t('product.sourceNoDate')) : t('product.noprice')}</p>
        <div class="pd-buy"${buy ? '' : ' hidden'}>${buy}</div>
        <div class="pd-links"><a class="btn btn-wa" href="${esc(waLink(raw(priced(p) ? 'wa.ask' : 'wa.askPrice', { name: p.ar })))}" ${ext}>${icon('whatsapp')}<span>${t(priced(p) ? 'product.wa' : 'card.ask')}</span></a>${p.post ? `<a class="btn btn-line" href="${esc(postUrl(p.post))}" ${ext}>${icon('instagram')}<span>${t('product.post')}</span></a>` : ''}</div>
        <ul class="pd-facts"><li>${icon('truck')}<span>${t('product.info.delivery')}</span></li><li>${icon('pin')}<span>${t('product.info.pickup')}</span></li><li>${icon('check')}<span>${t('product.info.photo')}</span></li></ul>
        ${p.specs ? `<div class="pd-specs"><h2>${t('product.specs')}</h2><dl>${p.specs.map((x) => `<div><dt>${esc(nm(x))}</dt><dd dir="auto">${esc(lang === 'ar' ? x.valueAr : x.valueEn)}</dd></div>`).join('')}</dl></div>` : ''}
      </div>
    </div>
    ${related.length ? `<div class="related">${sectionHead(t('product.related'))}${grid(related)}</div>` : ''}
  </div></section>`;
}

function totals(order, withFees = true) {
  const s = S();
  const d = s.delivery;
  let delivery;
  if (form.fulfil === 'pickup' && withFees) delivery = t('bag.delivery.free');
  else if (order.delivery) delivery = price(order.delivery);
  else if (!withFees && (d.amman || d.other)) delivery = t('bag.delivery.fees', { a: d.amman ? money(d.amman, lang) : raw('bag.delivery.confirm'), o: d.other ? money(d.other, lang) : raw('bag.delivery.confirm') });
  else delivery = t('bag.delivery.confirm');
  return `<dl class="sum"><div><dt>${t('bag.subtotal')}</dt><dd>${price(order.subtotal)}</dd></div>${order.savings ? `<div class="sum-save"><dt>${t('bag.savings')}</dt><dd>${price(order.savings)}</dd></div>` : ''}<div><dt>${t('bag.delivery')}</dt><dd>${delivery}</dd></div><div class="sum-total"><dt>${t('bag.total')}${order.delivery || (form.fulfil === 'pickup' && withFees) ? '' : `<small>${t('bag.total.note')}</small>`}</dt><dd>${price(order.total)}</dd></div></dl>`;
}
function bagPage() {
  const dropped = tidyBag();
  const order = priceOrder(content, bag);
  if (!order.lines.length) return `<section class="page"><div class="wrap">${empty(t('bag.empty.t'), t('bag.empty.s'), `<a class="btn btn-brand" href="#/shop">${t('hero.cta')}</a>`)}</div></section>`;
  const s = S();
  const listText = order.lines.map((l) => `• ${l.qty} × ${l.ar}`).join('\n');
  return `<section class="page"><div class="wrap">
    <div class="page-head"><h1 tabindex="-1">${t('bag.title')}</h1></div>${dropped ? `<p class="note-warn">${t('bag.dropped')}</p>` : ''}
    <div class="bag">
      <ul class="lines">${order.lines.map((l) => `<li class="line"><a class="line-img" href="#/p/${esc(l.id)}">${img(l.img, '')}</a><div class="line-main"><a class="line-name" href="#/p/${esc(l.id)}" dir="auto">${esc(nm(l))}</a><div class="line-price">${price(l.unit)}${l.was ? `<s>${price(l.was)}</s>` : ''}</div>
        <div class="line-tools"><div class="qty qty-sm" role="group" aria-label="${t('product.qty')}"><button type="button" data-act="qty" data-id="${esc(l.id)}"${l.opt ? ` data-opt="${esc(l.opt)}"` : ''} data-d="-1" aria-label="${t('bag.less')}">${icon('minus')}</button><output>${l.qty}</output><button type="button" data-act="qty" data-id="${esc(l.id)}"${l.opt ? ` data-opt="${esc(l.opt)}"` : ''} data-d="1" aria-label="${t('bag.more')}"${l.qty >= l.max ? ' disabled' : ''}>${icon('plus')}</button></div><button class="link-btn" type="button" data-act="remove" data-id="${esc(l.id)}"${l.opt ? ` data-opt="${esc(l.opt)}"` : ''}>${icon('trash')}<span>${t('bag.remove')}</span></button></div></div><div class="line-total${l.qty > 1 ? '' : ' is-one'}"><span>${t('bag.line')}</span><strong>${price(l.total)}</strong></div></li>`).join('')}</ul>
      <aside class="panel">${totals(order, false)}
        ${s.ordersOn ? `<a class="btn btn-brand btn-lg block" href="#/checkout">${t('bag.checkout')}${icon('arrow')}</a>` : `<a class="btn btn-wa btn-lg block" href="${esc(waLink(`${raw('wa.general')}\n${listText}`))}" ${ext}>${icon('whatsapp')}<span>${t('bag.waOnly')}</span></a>`}
        <p class="panel-note">${t('checkout.pay')}</p></aside>
    </div></div></section>`;
}

const field = (id, label, control, hint = '') => `<div class="f${formErrors[id] ? ' has-err' : ''}"><label for="f-${id}">${label}</label>${control}${hint ? `<small>${hint}</small>` : ''}${formErrors[id] ? `<p class="err" id="e-${id}">${t(`err.${id}`)}</p>` : ''}</div>`;
function checkoutPage() {
  tidyBag();
  const s = S();
  if (!s.ordersOn) return bagPage();
  const order = priceOrder(content, bag, form.fulfil, form.gov);
  if (!order.lines.length) return bagPage();
  fillForm();
  const v = (k) => esc(form[k] || '');
  const bad = (k) => (formErrors[k] ? ` aria-invalid="true" aria-describedby="e-${k}"` : '');
  return `<section class="page"><div class="wrap">
    <div class="page-head"><h1 tabindex="-1">${t('checkout.title')}</h1><p>${t('checkout.intro')}</p></div>
    <div class="bag">
      <form class="form" data-form="checkout" novalidate>
        ${shopper.guestLine()}
        ${field('name', t('f.name'), `<input id="f-name" name="name" type="text" autocomplete="name" maxlength="80" value="${v('name')}"${bad('name')}>`)}
        ${field('mobile', t('f.mobile'), `<input id="f-mobile" name="mobile" type="tel" inputmode="tel" dir="ltr" autocomplete="tel" maxlength="20" value="${v('mobile')}"${bad('mobile')}>`, t('f.mobile.hint'))}
        <fieldset class="f"><legend>${t('f.fulfil')}</legend><div class="seg">
          <label><input type="radio" name="fulfil" value="delivery"${form.fulfil !== 'pickup' ? ' checked' : ''}><span>${icon('truck')}${t('f.delivery')}</span></label>
          <label><input type="radio" name="fulfil" value="pickup"${form.fulfil === 'pickup' ? ' checked' : ''}><span>${icon('pin')}${t('f.pickup')}</span></label></div></fieldset>
        ${form.fulfil === 'pickup'
    ? field('branch', t('f.branch'), `<select id="f-branch" name="branch">${s.branches.map((b) => `<option value="${esc(b.id)}"${form.branch === b.id ? ' selected' : ''}>${esc(nm(b))}</option>`).join('')}</select>`)
    : `${field('gov', t('f.gov'), `<select id="f-gov" name="gov"${bad('gov')}><option value="">${t('f.gov.pick')}</option>${GOVERNORATES.map(([id, ar, en]) => `<option value="${id}"${form.gov === id ? ' selected' : ''}>${esc(lang === 'ar' ? ar : en)}</option>`).join('')}</select>`)}
           ${field('address', t('f.address'), `<textarea id="f-address" name="address" rows="2" maxlength="300" autocomplete="street-address"${bad('address')}>${v('address')}</textarea>`, t('f.address.hint'))}`}
        ${field('notes', t('f.notes'), `<textarea id="f-notes" name="notes" rows="2" maxlength="400">${v('notes')}</textarea>`)}
        <div class="f consent${formErrors.consent ? ' has-err' : ''}"><label><input type="checkbox" name="consent" id="f-consent"${form.consent ? ' checked' : ''}${bad('consent')}><span>${t('f.consent.pre')} <a href="#/terms" ${ext}>${t('footer.terms')}</a> ${t('f.consent.and')}${lang === 'en' ? ' ' : ''}<a href="#/privacy" ${ext}>${t('footer.privacy')}</a></span></label>${formErrors.consent ? `<p class="err" id="e-consent">${t('err.consent')}</p>` : ''}</div>
        ${sending?.say ? `<p class="note-warn" id="send-says" role="alert">${esc(sending.say)}</p>` : ''}
        <button class="btn btn-brand btn-lg block" type="submit"${sending?.busy || unreachable ? ' disabled' : ''}>${sending?.busy ? esc(says('sending')) : `${t('checkout.submit')}${icon('arrow')}`}</button>
      </form>
      <aside class="panel"><h2>${t('checkout.summary')}</h2><ul class="mini">${order.lines.map((l) => `<li><span>${l.qty} × <span dir="auto">${esc(nm(l))}</span></span><b>${price(l.total)}</b></li>`).join('')}</ul>${totals(order)}<p class="panel-note">${t('checkout.pay')}</p></aside>
    </div></div></section>`;
}

// The order message is always in Arabic: it is read by the store.
function orderMessage(o) {
  const m = (fils) => money(fils, 'ar');
  const gov = GOVERNORATES.find((g) => g[0] === o.gov);
  const branch = S().branches.find((b) => b.id === o.branch);
  return [
    'طلب جديد من موقع رينج هوم', `رقم الطلب: ${o.no}`, '',
    ...o.lines.map((l) => `• ${l.qty} × ${l.ar} = ${m(l.total)}`), '',
    `مجموع المنتجات: ${m(o.subtotal)}`,
    o.fulfil === 'pickup' ? `الاستلام من: ${branch ? branch.ar : 'الفرع'}` : `التوصيل: ${o.delivery ? m(o.delivery) : 'يؤكّده المتجر'}`,
    `الإجمالي${o.fulfil === 'pickup' || o.delivery ? '' : ' (بدون التوصيل)'}: ${m(o.total)}`, '',
    `الاسم: ${o.name}`, `الموبايل: ${o.mobile}`,
    ...(o.fulfil === 'pickup' ? [] : [`المحافظة: ${gov ? gov[1] : ''}`, `العنوان: ${o.address}`]),
    ...(o.notes ? [`ملاحظات: ${o.notes}`] : []),
  ].join('\n');
}
function orderPage() {
  const o = (db.get('orders', []) || []).find((x) => x && x.no === route.param);
  if (!o) return `<section class="page"><div class="wrap">${empty(t('order.missing'), '', `<a class="btn btn-brand" href="#/shop">${t('order.keep')}</a>`)}</div></section>`;
  const keep = form.fulfil; form.fulfil = o.fulfil;
  const sum = totals({ subtotal: o.subtotal, savings: o.savings, delivery: o.delivery, total: o.total });
  form.fulfil = keep;
  return `<section class="page"><div class="wrap narrow">
    <div class="done"><span class="done-ic">${icon('check')}</span><h1 tabindex="-1">${t('order.title')}</h1><p class="done-no">${t('order.number')}: <b dir="ltr">${esc(o.no)}</b></p><p>${t('order.next')}</p>
      <a class="btn ${LIVE ? 'btn-line' : 'btn-wa'} btn-lg block" href="${esc(waLink(LIVE ? raw('wa.order', { no: o.no }) : orderMessage(o)))}" ${ext}>${icon('whatsapp')}<span>${t('order.send')}</span></a>
      <div class="done-more"><a class="btn btn-line" href="${telLink()}">${icon('phone')}<span>${t('order.call')}</span></a><a class="btn btn-line" href="#/shop">${t('order.keep')}</a></div></div>
    <div class="panel"><h2>${t('checkout.summary')}</h2><ul class="mini">${o.lines.map((l) => `<li><span>${l.qty} × <span dir="auto">${esc(nm(l))}</span></span><b>${price(l.total)}</b></li>`).join('')}</ul>${sum}</div>
  </div></section>`;
}

function branchesPage() {
  const s = S();
  return `<section class="page"><div class="wrap">
    <div class="page-head"><h1 tabindex="-1">${t('visit.title')}</h1><p>${t('visit.text')}</p></div>
    ${branchCards()}
    <div class="visit-grid">
      <div class="panel"><h2>${t('visit.hours')}</h2><p class="with-ic">${icon('clock')}<span>${esc(nm(s.hours))}</span></p><p class="with-ic">${icon('parking')}<span>${t('visit.parking')}</span></p><p class="with-ic">${icon('truck')}<span>${t('product.info.delivery')}</span></p></div>
      <div class="panel"><h2>${t('visit.contact')}</h2><div class="contact-btns">
        ${s.whatsapp ? `<a class="btn btn-wa" href="${esc(waLink(raw('wa.general')))}" ${ext}>${icon('whatsapp')}<span>${t('visit.wa')}</span></a>` : ''}
        ${s.phone ? `<a class="btn btn-line" href="${telLink()}">${icon('phone')}${ltr(phoneText())}</a>` : ''}
        ${s.instagram ? `<a class="btn btn-line" href="${esc(s.instagram)}" ${ext}>${icon('instagram')}<span>${t('visit.ig')}</span></a>` : ''}
        ${s.facebook ? `<a class="btn btn-line" href="${esc(s.facebook)}" ${ext}>${icon('facebook')}<span>${t('visit.fb')}</span></a>` : ''}</div></div>
    </div></div></section>`;
}
function legalPage(doc) {
  const i = lang === 'ar' ? 0 : 1;
  const notice = trademarkNotice(lang, brandsOf(content));
  const para = (p) => { const text = esc(p.replace('{notice}', notice)); return text.startsWith('- ') ? `<li>${text.slice(2)}</li>` : `<p>${text}</p>`; };
  return `<section class="page"><div class="wrap narrow legal">
    <div class="page-head"><h1 tabindex="-1">${esc(doc.title[i])}</h1><p>${t('legal.updated', { date: dateText(LAST_UPDATED) })}</p></div>
    ${S().concept ? `<p class="note-warn">${t('legal.draft')}</p>` : ''}
    <p>${esc(doc.intro[i])}</p>
    ${doc.sections.map((sec) => `<h2>${esc(sec[i])}</h2>${sec[2 + i].map(para).join('')}`).join('')}
    ${doc === TERMS ? '' : `<p class="legal-notice">${esc(notice)}</p>`}
  </div></section>`;
}

const PAGES = {
  home: [homePage, ''], shop: [() => shopPage('shop'), 'nav.shop'], offers: [() => shopPage('offers'), 'offers.title'], saved: [() => shopPage('saved'), 'saved.title'],
  p: [productPage, ''], bag: [bagPage, 'bag.title'], checkout: [checkoutPage, 'checkout.title'], order: [orderPage, 'order.title'], branches: [branchesPage, 'visit.title'],
  account: [accountPage, ''], reset: [accountPage, ''],
  privacy: [() => legalPage(privacyFor(measure.active())), 'footer.privacy'], terms: [() => legalPage(TERMS), 'footer.terms'],
};

// ---------- the look chosen in the admin ----------
// Colours, corners, text size and logo are set as stylesheet variables. They are remembered for the
// next visit (boot.js), so the page does not open in the shipped colours first.
let lookSet = [];
function applyLook() {
  const { theme, motion } = S();
  const vars = themeVars(theme);
  const root = document.documentElement.style;
  for (const name of [...lookSet, ...Object.keys(db.get('look', null)?.vars || {})]) if (!(name in vars)) root.removeProperty(name);
  for (const [name, value] of Object.entries(vars)) root.setProperty(name, value);
  lookSet = Object.keys(vars);
  if (lookSet.length || !motion.doors) db.set('look', { vars, doors: motion.doors }); else db.del('look');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.brand);
  if (theme.logo) splashEl?.querySelectorAll('.splash-mark').forEach((old) => { const own = new Image(); own.className = 'splash-mark'; own.alt = ''; own.src = theme.logo; old.replaceWith(own); });
}
// The signed-in customer: the order form is filled with the name and mobile, and the order is kept in the account.
const shopper = window.Shopper({
  api: LIVE ? window.ShopperApi : window.ShopperDemo('rangehome:shoppers', () => db.get('orders', []), mine), flag: 'rangehome:signed-in',
  lang: () => lang, mobile: normalMobile, status: STATUS_WORDS, date: (iso) => dateText(iso.slice(0, 10)),
  cls: { button: 'btn btn-brand', ghost: 'btn btn-line', card: 'panel' },
  links: { terms: () => '#/terms', privacy: () => '#/privacy', account: () => '#/account', reset: (token) => `#/reset/${token}`, next: () => (bagCount() && S().ordersOn ? ['#/checkout', 'أكمل طلبك', 'Complete your order'] : null) },
  go() { history.replaceState(null, '', '#/account'); route = parseRoute(); render(true); },
  changed(who) { const el = app.querySelector('[data-form="checkout"]'); if (el) readForm(el); if (who) fillForm(); else { form.name = ''; form.mobile = ''; } render(); },
});
function fillForm() { const who = shopper.who(); if (who) { form.name ||= who.name; form.mobile ||= who.mobile; } }
function accountPage() { return '<section class="page"><div class="wrap"><div id="shopper"></div></div></section>'; }
const measure = createMeasurement({ enabled: MODE !== 'demo' && /^https?:$/.test(location.protocol), settings: S, text: t });

// ---------- drawing ----------
function render(focusHeading = false) {
  document.documentElement.dataset.at = route.name; // the style sheet shows photos whole on every page but the home page
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  const page = PAGES[route.name] || PAGES.home;
  if (!PAGES[route.name]) route = { name: 'home', param: '', q: {} };
  const shopName = lang === 'ar' ? 'رينج هوم' : 'Range Home';
  let title = page[1] ? raw(page[1]) : '';
  if (route.name === 'p') { const p = product(route.param); title = p ? nm(p) : raw('product.missing.t'); }
  if (route.name === 'shop' && category(route.param)) title = nm(category(route.param));
  if (route.name === 'account' || route.name === 'reset') title = shopper.title();
  document.title = title ? `${title} | ${shopName}` : (lang === 'ar' ? 'رينج هوم | أدوات منزلية' : 'Range Home | Homeware');
  app.innerHTML = `${header()}<main id="main">${page[0]()}</main>${footer()}${dock()}
    <a class="wa-float" href="${esc(waLink(raw('wa.general')))}" ${ext} aria-label="${t('fact.wa.t')}">${icon('whatsapp')}</a>
    ${measure.banner()}
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>`;
  const desk = document.getElementById('shopper');
  if (desk) { shopper.mount(desk, route.name === 'reset' ? route.param : ''); if (route.name === 'reset' && location.hash.includes(route.param)) history.replaceState(null, '', '#/account'); }
  showSetup();
  if (focusHeading) app.querySelector('main h1')?.focus({ preventScroll: true });
  if (route.name === 'shop' && route.q.focus) document.getElementById('shop-q')?.focus();
  // On narrow screens the category row scrolls sideways: bring the chosen one into view.
  const chosen = app.querySelector('.chips [aria-current]');
  if (chosen) { const row = chosen.parentElement; row.scrollLeft += chosen.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - chosen.offsetWidth) / 2; }
}
function syncCounts() {
  app.querySelectorAll('[data-count="bag"]').forEach((el) => { el.textContent = bagCount(); el.hidden = !bagCount(); });
  app.querySelectorAll('[data-count="saved"]').forEach((el) => { el.textContent = saved.length; el.hidden = !saved.length; });
}
function toast(text, href = '', label = '') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.innerHTML = `<span>${esc(text)}</span>${href ? `<a href="${href}">${esc(label)}</a>` : ''}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}
function go() {
  const before = route.name;
  route = parseRoute();
  menuOpen = false;
  pageQty = 1; pageOpt = '';
  if (route.name !== 'checkout') formErrors = {};
  if (['account', 'reset'].includes(before) && !['account', 'reset'].includes(route.name)) shopper.leavePage();
  const same = before === route.name && ['shop', 'offers', 'saved'].includes(route.name);
  render(!same);
  if (!same) window.scrollTo(0, 0);
}
function refreshResults() {
  const box = document.getElementById('results');
  if (box) box.innerHTML = shopResults(route.name);
}
function setQuery(patch) {
  const next = { cat: route.name === 'shop' ? route.param : '', q: route.q.q || '', sort: route.q.sort || '', offers: route.q.offers || '', ...patch };
  const hash = shopHash(next, route.name);
  history.replaceState(null, '', hash);
  route = parseRoute();
  refreshResults();
}

// ---------- actions ----------
// What the live checkout may have to say. [Arabic, English]
const LIVE_SAYS = {
  unreachable: ['تعذّر تحميل الأسعار الحالية، فالطلب متوقف مؤقتاً.', 'The current prices could not be loaded, so ordering is paused.'],
  reload: ['حمّل الصفحة من جديد', 'Reload the page'],
  sending: ['جارٍ إرسال الطلب…', 'Sending the order…'],
  network: ['لم يصل الطلب إلى المتجر. تأكّد من الإنترنت واضغط الزر مرة أخرى، ولن يتكرر الطلب.', 'The order did not reach the store. Check the internet and press the button again; the order will not be sent twice.'],
  server: ['تعذّر حفظ الطلب الآن. حاول بعد دقيقة، أو اتصل بالمتجر.', 'The order could not be saved now. Try again in a minute, or call the store.'],
  locked: ['وصلت طلبات كثيرة من هذه الشبكة. حاول بعد ساعة، أو اتصل بالمتجر.', 'Many orders came from this network. Try again in an hour, or call the store.'],
  'price-changed': ['تغيّر سعر في السلة قبل لحظات. راجع المجموع الجديد ثم أكّد الطلب.', 'A price in your bag has just changed. Check the new total, then confirm.'],
  'not-available': ['منتج في السلة لم يعد متوفراً وأُزيل منها. راجع الطلب ثم أكّده.', 'A product in your bag is no longer available and was removed. Check the order, then confirm.'],
  'few-left': ['الكمية المطلوبة من «{name}» غير متوفرة كلها. خفّف الكمية ثم أكّد الطلب.', 'The full quantity of “{name}” is not available. Lower it, then confirm.'],
  'orders-off': ['المتجر لا يستقبل طلبات من الموقع الآن. تواصل معه عبر واتساب أو الهاتف.', 'The store is not taking orders on the site now. Contact it on WhatsApp or by phone.'],
};
const says = (code, values) => fill((LIVE_SAYS[code] || LIVE_SAYS.server)[lang === 'ar' ? 0 : 1], values || {});
function readForm(el) {
  const data = new FormData(el);
  for (const key of ['name', 'mobile', 'gov', 'address', 'notes', 'branch']) if (data.has(key)) form[key] = String(data.get(key)).trim();
  form.fulfil = data.get('fulfil') === 'pickup' ? 'pickup' : 'delivery';
  form.consent = data.get('consent') === 'on';
}
function submitOrder(el) {
  readForm(el);
  tidyBag();
  const mobile = normalMobile(form.mobile || '');
  formErrors = {};
  if ((form.name || '').length < 3) formErrors.name = true;
  if (!mobile) formErrors.mobile = true;
  if (form.fulfil === 'delivery') {
    if (!GOVERNORATES.some((g) => g[0] === form.gov)) formErrors.gov = true;
    if ((form.address || '').length < 5) formErrors.address = true;
  }
  if (!form.consent) formErrors.consent = true;
  const order = priceOrder(content, bag, form.fulfil, form.gov);
  if (Object.keys(formErrors).length || !order.lines.length) {
    render();
    const first = ['name', 'mobile', 'gov', 'address', 'consent'].find((k) => formErrors[k]);
    if (first) document.getElementById(`f-${first}`)?.focus();
    return;
  }
  const branch = S().branches.find((b) => b.id === form.branch) || S().branches[0];
  if (LIVE) { sendToServer(order, mobile, branch); return; }
  const o = {
    no: newOrderNo(), at: new Date().toISOString(), status: 'new', customer: shopper.api?.id() || '', consent: true, name: form.name.slice(0, 80), mobile, fulfil: form.fulfil,
    branch: form.fulfil === 'pickup' && branch ? branch.id : '', gov: form.fulfil === 'delivery' ? form.gov : '', address: form.fulfil === 'delivery' ? form.address.slice(0, 300) : '', notes: (form.notes || '').slice(0, 400),
    lines: order.lines.map(({ id, opt, ar, en, qty, unit, total }) => ({ id, ...(opt ? { opt } : {}), ar, en, qty, unit, total })), subtotal: order.subtotal, savings: order.savings, delivery: order.delivery, total: order.total,
  };
  const orders = db.get('orders', []);
  db.set('orders', [o, ...(Array.isArray(orders) ? orders : [])].slice(0, 200));
  sendAlert(orderMessage(o)); // only when an alert was set up in this very browser (admin, Settings)
  measure.order(o);
  bag = []; db.set('bag', bag);
  form = shopper.who() ? { fulfil: 'delivery' } : { fulfil: 'delivery', name: form.name, mobile: form.mobile };
  location.hash = `#/order/${o.no}`;
}

// Live: the server checks everything again, gives the order its number and tells the shop. The same token goes
// with every try, so a lost answer or a double press never makes two orders.
async function sendToServer(order, mobile, branch) {
  const pick = form.fulfil === 'pickup';
  const body = {
    lang, name: form.name.slice(0, 80), mobile, fulfil: form.fulfil, branch: pick && branch ? branch.id : '', gov: pick ? '' : form.gov, address: pick ? '' : form.address.slice(0, 300), notes: (form.notes || '').slice(0, 400), consent: true,
    lines: order.lines.map(({ id, opt, qty }) => ({ id, ...(opt ? { opt } : {}), qty })), total: order.total,
  };
  const same = JSON.stringify(body);
  if (sending?.busy) return;
  sending = { busy: true, same, token: sending?.same === same ? sending.token : newToken(), say: '' };
  render(false);
  const r = await sendOrder({ ...body, token: sending.token });
  sending.busy = false;
  if (r.ok) {
    const o = {
      no: r.no, at: new Date().toISOString(), status: 'new', consent: true, ...body,
      lines: order.lines.map(({ id, opt, ar, en, qty, unit, total }) => ({ id, ...(opt ? { opt } : {}), ar, en, qty, unit, total })), subtotal: order.subtotal, savings: order.savings, delivery: order.delivery, total: r.total ?? order.total,
    };
    const orders = db.get('orders', []);
    db.set('orders', [o, ...(Array.isArray(orders) ? orders : [])].slice(0, 200));
    if (!r.repeat) measure.order(o);
    sending = null; bag = []; db.set('bag', bag);
    form = { fulfil: 'delivery', name: form.name, mobile: form.mobile };
    location.hash = `#/order/${o.no}`;
    return;
  }
  if (['name', 'mobile', 'gov', 'address', 'consent'].includes(r.error)) formErrors[r.error] = true;
  else sending.say = says(r.error, { name: nm(product(r.id) || {}) });
  // Prices, stock or the switch for orders changed since this page was opened: the page takes the new ones.
  if (['price-changed', 'not-available', 'few-left', 'orders-off', 'branch'].includes(r.error)) { const now = await loadContent(MODE); if (now.source === 'server') { content = now.content; applyLook(); tidyBag(); } }
  render(false);
  document.getElementById('send-says')?.scrollIntoView({ block: 'center' });
}

document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-act]');
  if (!el) return;
  const { act, id } = el.dataset;
  if (act === 'reload') { location.reload(); return; }
  if (act === 'add') {
    const base = product(id);
    const p = base && (el.dataset.qty === 'page' ? pagePick(base) : asSold(base));
    if (!p || !canBuy(p)) return;
    const line = bag.find((l) => sameLine(l, id, p.opt));
    const wanted = (line ? line.qty : 0) + (el.dataset.qty === 'page' ? pageQty : 1);
    const qty = Math.min(maxQty(p), wanted);
    if (line) line.qty = qty;
    else if (bag.length < MAX_LINES) bag.push(bagLine({ id, opt: p.opt }, qty));
    db.set('bag', bag); syncCounts(); toast(raw(qty < wanted ? 'toast.max' : 'toast.added'), '#/bag', raw('toast.view'));
  } else if (act === 'save') {
    const on = !saved.includes(id);
    saved = on ? [...saved, id] : saved.filter((x) => x !== id);
    db.set('saved', saved); syncCounts();
    if (route.name === 'saved' && !on) { render(); return; }
    app.querySelectorAll(`.heart[data-id="${CSS.escape(id)}"]`).forEach((b) => { b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', raw(on ? 'card.unsave' : 'card.save')); });
    toast(raw(on ? 'toast.saved' : 'toast.unsaved'), on ? '#/saved' : '', on ? raw('toast.view') : '');
  } else if (act === 'pq') {
    const p = product(id);
    if (!p) return;
    pageQty = Math.min(maxQty(pagePick(p)), Math.max(1, pageQty + Number(el.dataset.d)));
    const out = document.getElementById('pq'); if (out) out.textContent = pageQty;
  } else if (act === 'qty' || act === 'remove') {
    const line = bag.find((l) => sameLine(l, id, el.dataset.opt));
    if (!line) return;
    const p = sold(line);
    const qty = act === 'remove' ? 0 : line.qty + Number(el.dataset.d);
    if (qty < 1) bag = bag.filter((l) => l !== line); else line.qty = Math.min(p ? maxQty(p) : line.qty, qty);
    db.set('bag', bag); render();
  } else if (act === 'consent' || act === 'consent-open') {
    if (act === 'consent') measure.choose(el.dataset.v); else measure.ask();
    app.querySelector('.consent-banner')?.remove();
    app.insertAdjacentHTML('beforeend', measure.banner());
    app.querySelector('.consent-banner button')?.focus();
  } else if (act === 'lang') {
    lang = lang === 'ar' ? 'en' : 'ar'; db.set('lang', lang);
    const formEl = app.querySelector('[data-form="checkout"]'); if (formEl) readForm(formEl);
    render();
  } else if (act === 'menu' || act === 'menu-close') {
    menuOpen = act === 'menu'; render();
    if (menuOpen) app.querySelector('.drawer-panel a')?.focus();
  } else if (act === 'show-dot') {
    const to = Number(el.dataset.i), n = el.parentElement.children.length;
    if (to !== showAt) showGo(to, (((to - showAt) % n) + n) % n <= n / 2 ? 1 : -1); // the shorter way round
  } else if (act === 'show-step') {
    const dir = Number(el.dataset.dir);
    showGo(showAt + dir, dir);
  } else if (act === 'show-pause') {
    showPaused = !showPaused;
    const root = document.getElementById('show');
    root?.classList.toggle('is-paused', showPaused);
    root?.closest('.hero')?.classList.toggle('is-paused', showPaused);
    // The slow zoom of the middle picture is a transition, which the stylesheet cannot hold still: stop and restart it here.
    try { for (const move of root.getAnimations({ subtree: true })) if (typeof CSSTransition !== 'undefined' && move instanceof CSSTransition) { if (showPaused && move.playState === 'running') move.pause(); else if (!showPaused && move.playState === 'paused') move.play(); } } catch { /* an older browser: the zoom simply finishes */ }
    el.setAttribute('aria-label', raw(showPaused ? 'hero.show.play' : 'hero.show.pause'));
    el.innerHTML = icon(showPaused ? 'play' : 'pause');
  }
});
document.addEventListener('click', (event) => { const link = event.target.closest('a[href]'); if (link) measure.link(link.getAttribute('href')); });
document.addEventListener('submit', (event) => {
  const el = event.target.closest('[data-form]');
  if (!el) return;
  event.preventDefault();
  if (el.dataset.form === 'search') { const q = new FormData(el).get('q').trim(); location.hash = shopHash({ q }); }
  if (el.dataset.form === 'checkout') submitOrder(el);
});
let typing = 0;
document.addEventListener('input', (event) => {
  const el = event.target;
  if (el.dataset?.input === 'q') { clearTimeout(typing); typing = setTimeout(() => setQuery({ q: el.value.trim() }), 180); }
});
document.addEventListener('change', (event) => {
  const el = event.target;
  if (el.dataset?.input === 'sort') setQuery({ sort: el.value });
  if (el.dataset?.input === 'opt') pickOption(el.value);
  if (el.dataset?.input === 'offers') setQuery({ offers: el.checked ? '1' : '' });
  const formEl = el.closest('[data-form="checkout"]');
  if (formEl) {
    readForm(formEl);
    if (el.name === 'fulfil' || el.name === 'gov') { formErrors = {}; render(); document.querySelector(el.name === 'gov' ? '#f-gov' : `input[name="fulfil"][value="${form.fulfil}"]`)?.focus(); }
  }
});
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && menuOpen) { menuOpen = false; render(); } });
window.addEventListener('hashchange', go);
// A new width (a turned phone, a resized window) changes where the moving row starts. A height change alone, such as the address bar sliding away, does not.
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => { if (window.innerWidth !== lastWidth) { lastWidth = window.innerWidth; showFit(); } });
// The site's font arrives after the first drawing and changes how tall the words above the row are.
document.fonts?.addEventListener?.('loadingdone', showFit);
// Another tab (the admin) saved a preview or the bag changed: show it here too.
window.addEventListener('storage', async (event) => {
  if (!event.key || !event.key.startsWith('rangehome:')) return;
  if (event.key === 'rangehome:look') return; // written by this very drawing in another tab
  if (event.key === 'rangehome:content') { content = (await loadContent(MODE)).content; applyLook(); }
  loadLocal(); render();
});

(async () => {
  loadLocal();
  route = parseRoute();
  { const loaded = await loadContent(MODE); content = loaded.content; unreachable = loaded.source === 'failed'; }
  applyLook();
  showPaused = !S().motion.banner; // the shop asked for a banner that stands still until someone presses play
  if (!S().motion.doors) splashOpen();
  // Search engines stay out while the concept notice is on (the hosted build also ships a blocking robots.txt).
  if (!content.settings.concept) document.querySelector('meta[name="robots"]')?.remove();
  render();
  shopper.start();
  measure.start();
  // The opening screen waits for the first pictures of the top banner (at most 2.5 seconds).
  const pics = [...document.querySelectorAll('#show .slide')].filter((el) => Math.abs(Number(el.dataset.pos)) < 2).map((el) => el.querySelector('img')).filter(Boolean);
  await Promise.race([Promise.all(pics.map((im) => (im.decode ? im.decode().catch(() => {}) : null))), new Promise((done) => setTimeout(done, 2500))]);
  splashLeave();
})();
