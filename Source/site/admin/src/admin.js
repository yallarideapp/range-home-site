// Range Home admin. Edits are a draft until they are saved.
// Live copy (its own server): a password opens the panel, "Publish" changes the site for everyone, and orders
// come from every customer. live/live-panel.js holds the sign-in and the "Alerts & email" section.
// Demo and file-hosted copies have no server: "Save preview" shows the edits on the storefront in this browser;
// "Download the site file" writes content.json, which the shop uploads beside index.html to publish.
// The backup file is the same content with the stock counts left in; it is never uploaded.
import { cleanContent, publicContent, defaultContent, isSiteFile, LIMITS, imageOk, postCode, postUrl, categoryImage, heroItems } from '../../../shared/content.js';
import { toFils, jd, money, hasOffer, priced, savingPct, unitPrice, hasOptions, manyPrices, syncProduct, latinDigits, GOVERNORATES } from '../../../shared/pricing.js';
import { TEXT, IMPORTANT_TEXT, TEXT_AREAS } from '../../../shared/site-text.js';
import { THEME, CORNERS, TEXT_SIZES, hexOk, themeProblem, themeVars } from '../../../shared/theme.js';
import { trackingOk } from '../../../shared/tracking.js';
import { campaignState, dayOk } from '../../../shared/campaign.js';
import { alertsState, saveAlerts, clearAlerts, testAlert, findChats } from '../../src/order-alerts.js';
import { db, loadContent } from '../../src/store.js';
import { icon, logoMark } from '../../src/icons.js';
import { AR } from './ar.js';
import { goLive } from '../../../shared/live.js';
import { mine } from '../../../shared/history.js';
import '../../src/shopper/shopper-rules.js';
import '../../src/shopper/shopper-admin.js';

if (__MODE__ !== 'live') require('../../src/shopper/shopper-demo.js');

const MODE = __MODE__;
const LIVE = MODE === 'live';
if (LIVE) goLive();
const Panel = window.LivePanel;
// Live only: the version being edited, and the orders the server sent.
const server = { version: 0, orders: [], counts: {}, more: false, busy: false, alertsOn: null, wrong: '' };
const root = document.getElementById('admin');
let lang = db.get('adminLang', 'ar') === 'en' ? 'en' : 'ar';
let draft = null;
let baseline = '';
let dirty = false;
let source = 'shipped';
let tab = 'overview';
const ui = { q: '', cat: 'all', edit: null, area: 'important', textQ: '', orders: 'all', orderQ: '', orderMax: 20, open: null, modal: null, msg: null, newCat: null, alerts: null };
const LOW_STOCK = 3; // this many left, or fewer, is marked on the product's card

window.__adminMissing = new Set();
// The English sentence is the key. "##" separates two meanings of the same words.
function t(en, values) {
  let s = en;
  if (lang === 'ar') { if (AR[en]) s = AR[en]; else window.__adminMissing.add(en); }
  s = s.split('##')[0];
  return esc(values ? s.replace(/\{(\w+)\}/g, (m, k) => (k in values ? `\u2068${values[k]}\u2069` : m)) : s);
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nm = (o) => (lang === 'ar' ? o.ar : o.en) || o.ar || o.en || '';
const uploaded = new Map(); // live: a picture chosen now shows from this browser until it is published
const picSrc = (src) => (src.startsWith('data:') || src.startsWith('blob:') ? src : uploaded.get(src) || `../${esc(src)}`);
const img = (src, cls = '') => (src ? `<img class="${cls}" src="${picSrc(src)}" alt="" loading="lazy" decoding="async">` : `<span class="noimg ${cls}">${logoMark(36)}</span>`);
const orders = () => { if (LIVE) return server.orders; const o = db.get('orders', []); return Array.isArray(o) ? o.filter((x) => x && x.no) : []; };
const STATUS = [['new', 'New'], ['confirmed', 'Confirmed'], ['out', 'Out for delivery'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']];
const TABS = [['overview', 'Overview', 'home'], ['orders', 'Orders', 'bag'], ['customers', 'Customers', 'user'], ['products', 'Products & prices', 'tag'], ['campaign', 'Campaign', 'megaphone'], ['branches', 'Branches', 'store'], ['home', 'Banner & home page', 'image'], ['categories', 'Categories', 'grid'], ['texts', 'Website texts', 'globe'], ['contact', 'Contact & delivery', 'phone'], ['look', 'Appearance & images', 'palette'], ['alerts', 'Alerts & email', 'send'], ['settings', 'Settings', 'settings']];
const dateTime = (iso) => { try { return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)); } catch { return iso; } };

// A path names a field of the draft ("products.3.price"). One that starts with "@" names a field of
// the new category's form, which joins the draft only when it is added.
const holder = (path) => (path.startsWith('@.') ? [ui.newCat, path.slice(2)] : [draft, path]);
function getPath(path) { const [from, rest] = holder(path); return rest.split('.').reduce((o, k) => (o == null ? o : o[k]), from); }
function setPath(path, value) {
  const [from, rest] = holder(path);
  const keys = rest.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => o[k], from);
  if (value === undefined) delete target[last]; else target[last] = value;
  if (from !== draft) return;
  if (keys[0] === 'products') syncProduct(draft.products[keys[1]]); // the "from" price and "out of stock" follow the options
  markDirty();
}
function markDirty() {
  dirty = true;
  root.querySelector('.state')?.classList.add('is-dirty');
  root.querySelectorAll('[data-needs-dirty]').forEach((b) => { b.disabled = false; });
}

// What must be fixed before the draft can be saved or downloaded.
function problems() {
  const list = [];
  draft.products.forEach((p) => {
    const label = p.ar || p.en || p.id;
    if (!p.ar.trim() && !p.en.trim()) list.push(t('A product has no name.'));
    (p.options || []).forEach((o) => {
      if (!o.ar.trim() && !o.en.trim()) list.push(t('{name}: an option has no name.', { name: label }));
      if (o.offer != null && !(priced(o) && o.offer < o.price)) list.push(t('{name}: the offer price must be lower than the price, or left empty.', { name: `${label} (${o.ar || o.en})` }));
    });
    if (!hasOptions(p) && p.offer != null && !(priced(p) && p.offer < p.price)) list.push(t('{name}: the offer price must be lower than the price, or left empty.', { name: label }));
    if (!draft.categories.some((c) => c.id === p.cat)) list.push(t('{name}: choose a category.', { name: label }));
  });
  draft.categories.forEach((c) => { if (!c.ar.trim() && !c.en.trim()) list.push(t('A category has no name.')); });
  if (!/^\d{9,15}$/.test(draft.settings.whatsapp)) list.push(t('The WhatsApp number needs its country code, digits only.'));
  if (!/^\d{6,15}$/.test(draft.settings.phone)) list.push(t('The phone number is missing.'));
  const c = draft.settings.campaign;
  if (c.on && !(c.ar.trim() || c.en.trim())) list.push(t('The campaign has no name.'));
  if (c.on && !(dayOk(c.start) && dayOk(c.end) && c.start <= c.end)) list.push(t('The campaign needs a first day and a last day, in that order.'));
  if (themeProblem(draft.settings.theme)) list.push(lookProblem());
  if (root.querySelector('.bad')) list.push(t('A highlighted field holds a value that cannot be used.'));
  return [...new Set(list)];
}

// ---------- views ----------
const freshCount = () => (LIVE ? server.counts.new || 0 : orders().filter((o) => (o.status || 'new') === 'new').length);
function shell(body) {
  const fresh = freshCount();
  const own = draft.settings.theme.logo;
  return `<header class="bar">
      <a class="brand" href="#overview">${own ? `<img class="logo-mark" src="${picSrc(own)}" alt="" width="36" height="36">` : logoMark(36)}<span><b>${t('Range Home')}</b><i>${t('Admin panel')}</i></span></a>
      <span class="state${dirty ? ' is-dirty' : ''}"><b class="s-dirty">${t('Unsaved changes')}</b><b class="s-clean">${t(LIVE ? (server.version ? 'Published for everyone' : 'Not published yet') : source === 'browser' ? 'Preview saved in this browser' : source === 'file' ? 'Showing the published site file' : 'Showing the shipped content')}</b></span>
      <div class="bar-tools">
        <button class="btn btn-brand" type="button" data-act="save" data-needs-dirty${(dirty || (LIVE && !server.version)) && !server.busy ? '' : ' disabled'}>${t(!LIVE ? 'Save preview' : server.busy ? 'Publishing…' : 'Publish')}</button>
        <button class="btn" type="button" data-act="discard" data-needs-dirty${dirty ? '' : ' disabled'}>${t('Discard')}</button>
        <a class="btn" href="../index.html" target="_blank" rel="noopener">${t('View the site')}</a>
        <button class="btn btn-round" type="button" data-act="lang" aria-label="${lang === 'ar' ? 'Switch to English' : 'التحويل إلى العربية'}">${lang === 'ar' ? 'EN' : 'ع'}</button>
        ${LIVE ? `<button class="btn" type="button" data-act="sign-out">${t('Sign out')}</button>` : ''}
      </div>
    </header>
    <div class="layout">
      <nav class="side" aria-label="${t('Sections')}">${TABS.map(([id, label, ic]) => `<a href="#${id}"${tab === id ? ' aria-current="page"' : ''}>${icon(ic)}<span>${t(label)}</span>${id === 'orders' && fresh ? `<b class="pill">${fresh}</b>` : ''}</a>`).join('')}</nav>
      <main class="main" id="main">
        ${ui.msg ? `<div class="msg msg-${ui.msg.kind}" role="status">${ui.msg.html}<button type="button" class="x" data-act="msg-close" aria-label="${t('Close')}">${icon('close')}</button></div>` : ''}
        ${LIVE || ['overview', 'orders', 'customers', 'alerts'].includes(tab) ? '' : `<p class="notice">${icon('globe')}<span>${t('Browser-only preview: changes are kept in this browser. To publish them for every visitor, download the site file in Settings and upload it beside index.html.')}</span></p>`}
        ${body}
      </main>
    </div>${ui.modal ? modal() : ''}`;
}
const head = (title, text = '', tools = '') => `<div class="head"><div><h1>${title}</h1>${text ? `<p>${text}</p>` : ''}</div>${tools ? `<div class="head-tools">${tools}</div>` : ''}</div>`;
const field = (label, control, hint = '') => `<label class="f"><span>${label}</span>${control}${hint ? `<small>${hint}</small>` : ''}</label>`;
const input = (path, extra = '') => `<input type="text" data-path="${path}" value="${esc(getPath(path) ?? '')}" ${extra}>`;
const area = (path, extra = '') => `<textarea rows="2" data-path="${path}" ${extra}>${esc(getPath(path) ?? '')}</textarea>`;
const moneyInput = (path, extra = '') => { const v = getPath(path); return `<input type="text" inputmode="decimal" dir="ltr" data-path="${path}" data-kind="money" value="${Number.isInteger(v) ? jd(v) : ''}" ${extra}>`; };
const countInput = (path, extra = '') => `<input type="text" inputmode="numeric" dir="ltr" data-path="${path}" data-kind="count" maxlength="5" value="${getPath(path) ?? ''}" ${extra}>`;
const dateInput = (path) => `<input type="date" data-path="${path}" data-kind="date" value="${esc(getPath(path) ?? '')}">`;
const upload = (path, label, cls = 'btn') => `<label class="${cls}">${icon('upload')}<span>${label}</span><input type="file" accept="image/*" data-upload="${path}"></label>`;
const check = (path, label, invert = false) => `<label class="tick"><input type="checkbox" data-path="${path}" data-kind="${invert ? 'not' : 'bool'}"${(invert ? !getPath(path) : getPath(path)) ? ' checked' : ''}><span>${label}</span></label>`;

function overview() {
  const list = orders();
  const p = draft.products;
  const stats = [[t('New orders'), freshCount(), '#orders'], [t('Products shown'), p.filter((x) => !x.hidden).length, '#products'], [t('Out of stock'), p.filter((x) => !x.hidden && x.soldOut).length, '#products'], [t('On offer'), p.filter((x) => !x.hidden && hasOffer(x)).length, '#products']];
  const d = draft.settings.delivery;
  const shownNow = p.filter((x) => !x.hidden);
  const withPhoto = shownNow.filter((x) => x.img).length;
  const steps = [
    [null, t('Check every price and offer against the store today'), t('The shipped prices come from Instagram posts dated 2 to 18 Dec 2026.'), '#products'],
    [null, t('Add prices for the products marked "price on request"'), t('{n} products were posted without a price.', { n: p.filter((x) => !priced(x)).length }), '#products'],
    [withPhoto === shownNow.length, t('A real photo for every product'), t('{n} of the {all} products shown have a photo.', { n: withPhoto, all: shownNow.length }), '#products'],
    [null, t('Confirm the phone, WhatsApp, addresses and opening hours'), t('They were read from the store’s Instagram page.'), '#contact'],
    [!!(d.amman || d.other), t('Set the delivery fees'), t('Until they are set, the site says the store confirms the fee.'), '#contact'],
    [null, t('Have the owner review the Privacy Policy and the Terms'), t('They were drafted from what the site does. Returns, warranty and payment terms are left for the store.'), ''],
    [!!draft.settings.theme.logo, t('Replace the traced logo with the store’s original file'), t('The logo on the site was traced from the store’s Instagram picture.'), '#look'],
    [!draft.settings.adminLink, t('Hide the admin button from customers'), t('It shows at the top of every page so you find this panel quickly.'), '#settings'],
    [!draft.settings.concept, t('Turn off the concept notice'), t('Only when the store adopts the site. It also lets search engines in.'), '#settings'],
    [LIVE ? server.alertsOn : null, t('Turn on order alerts'), t('On your phone or by email, so no order waits.'), '#alerts'],
    [null, t('Hosting and domain in the store’s own name'), t('See the hosting guide delivered with the site.'), ''],
  ];
  return `${head(t('Overview'), t('A quick look at the shop and what is left before going live.'))}
    <div class="stats">${stats.map(([label, n, href]) => `<a class="stat" href="${href}"><b>${n}</b><span>${label}</span></a>`).join('')}</div>
    <section class="card"><div class="card-head"><h2>${t('Latest orders')}</h2><a href="#orders">${t('All orders')}</a></div>
      ${list.length ? `<ul class="rows">${list.slice(0, 5).map((o) => `<li><b dir="ltr">${esc(o.no)}</b><span>${esc(o.name)}</span><span>${esc(money(o.total, lang))}</span><i class="chip st-${esc(o.status || 'new')}">${t((STATUS.find((s) => s[0] === (o.status || 'new')) || STATUS[0])[1])}</i></li>`).join('')}</ul>` : `<p class="muted">${t(LIVE ? 'No orders yet.' : 'No orders yet in this browser. Place a test order from the storefront to see it here.')}</p>`}</section>
    <section class="card"><div class="card-head"><h2>${t('Before the site goes live')}</h2></div>
      <ul class="steps">${steps.map(([done, title, text, href]) => `<li class="${done === true ? 'is-done' : done === false ? 'is-todo' : ''}"><span class="step-ic">${done === true ? icon('check') : ''}</span><div><b>${title}</b><p>${text}</p></div>${href ? `<a class="btn btn-sm" href="${href}">${t('Open')}</a>` : ''}</li>`).join('')}</ul></section>`;
}

// "أحمد" finds "احمد", and Arabic digits find Latin ones.
const plain = (text) => latinDigits(String(text || '')).toLowerCase().replace(/[\u064b-\u065f\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const foldWords = (q) => plain(q).split(/\s+/).filter(Boolean);
const matches = (words, text) => { const hay = plain(text); return words.every((w) => hay.includes(w)); };

const FIND = LIVE ? 'Search by number, name or mobile' : 'Search by number, name, mobile or product';
function ordersView() {
  const all = orders();
  const words = foldWords(ui.orderQ);
  const found = LIVE ? all : all.filter((o) => (ui.orders === 'all' || (o.status || 'new') === ui.orders) && matches(words, `${o.no} ${o.name} ${o.mobile} ${o.address || ''} ${o.lines.map((l) => `${l.ar} ${l.en}`).join(' ')}`));
  const list = LIVE ? all : found.slice(0, ui.orderMax);
  const count = (s) => (LIVE ? server.counts[s] || 0 : all.filter((o) => (o.status || 'new') === s).length);
  const total = LIVE ? Object.values(server.counts).reduce((n, x) => n + x, 0) : all.length;
  return `${head(t('Orders'), t(LIVE ? 'Every order sent from the site. The list renews itself.' : 'Orders prepared at the checkout in this browser. On the live site the store receives each order as a WhatsApp message from the customer.'))}
    <div class="tabs"><button type="button" data-act="orders" data-v="all" class="${ui.orders === 'all' ? 'is-on' : ''}">${t('All')} <i>${total}</i></button>${STATUS.map(([id, label]) => `<button type="button" data-act="orders" data-v="${id}" class="${ui.orders === id ? 'is-on' : ''}">${t(label)} <i>${count(id)}</i></button>`).join('')}</div>
    ${server.wrong ? `<p class="notice is-bad"><span>${server.wrong}</span></p>` : ''}
    ${total ? `<div class="filters"><input type="search" data-ui="orderQ" value="${esc(ui.orderQ)}" placeholder="${t(FIND)}" aria-label="${t(FIND)}"></div>` : ''}
    <div class="olist" id="olist">${list.length ? list.map((o) => {
    const open = ui.open === o.no;
    const gov = GOVERNORATES.find((g) => g[0] === o.gov);
    const branch = draft.settings.branches.find((b) => b.id === o.branch);
    return `<article class="order${open ? ' is-open' : ''}">
        <button class="order-top" type="button" data-act="open-order" data-no="${esc(o.no)}" aria-expanded="${open}"><b dir="ltr">${esc(o.no)}</b><span>${esc(o.name)}</span><span class="muted"><bdi dir="ltr">${esc(o.mobile)}</bdi> · ${esc(dateTime(o.at))}</span><strong>${esc(money(o.total, lang))}</strong><i class="chip st-${esc(o.status || 'new')}">${t((STATUS.find((s) => s[0] === (o.status || 'new')) || STATUS[0])[1])}</i></button>
        ${open ? `<div class="order-body">
          <dl class="facts"><div><dt>${t('Customer')}</dt><dd>${esc(o.name)}</dd></div><div><dt>${t('Mobile')}</dt><dd dir="ltr">${esc(o.mobile)}</dd></div>
            <div><dt>${t('Receiving')}</dt><dd>${o.fulfil === 'pickup' ? `${t('Pickup')}: ${esc(branch ? nm(branch) : '')}` : `${t('Delivery')}: ${esc(gov ? (lang === 'ar' ? gov[1] : gov[2]) : '')}`}</dd></div>
            ${o.address ? `<div><dt>${t('Address')}</dt><dd>${esc(o.address)}</dd></div>` : ''}${o.notes ? `<div><dt>${t('Customer notes')}</dt><dd>${esc(o.notes)}</dd></div>` : ''}</dl>
          <ul class="rows">${o.lines.map((l) => `<li><span>${l.qty} × <span dir="auto">${esc(nm(l))}</span></span><span>${esc(money(l.total, lang))}</span></li>`).join('')}
            <li class="sumrow"><span>${t('Products total')}</span><span>${esc(money(o.subtotal, lang))}</span></li>
            <li class="sumrow"><span>${t('Delivery fee')}</span><span>${o.fulfil === 'pickup' ? t('Pickup') : o.delivery ? esc(money(o.delivery, lang)) : t('Confirmed by the store')}</span></li>
            <li class="sumrow total"><span>${t('Total')}</span><span>${esc(money(o.total, lang))}</span></li></ul>
          <div class="order-tools">${field(t('Status'), `<select data-order="${esc(o.no)}" data-field="status">${STATUS.map(([id, label]) => `<option value="${id}"${(o.status || 'new') === id ? ' selected' : ''}>${t(label)}</option>`).join('')}</select>`)}
            ${field(t('Private note'), `<input type="text" maxlength="300" data-order="${esc(o.no)}" data-field="note" value="${esc(o.note || '')}">`)}
            <a class="btn" href="https://wa.me/962${esc(o.mobile.slice(1))}" target="_blank" rel="noopener">${icon('whatsapp')}<span>${t('WhatsApp the customer')}</span></a>
            <button class="btn btn-danger" type="button" data-act="ask-delete-order" data-no="${esc(o.no)}">${icon('trash')}<span>${t('Delete')}</span></button></div>
        </div>` : ''}</article>`;
  }).join('') : `<p class="empty">${t('No orders here.')}</p>`}${LIVE ? (server.more ? `<button class="btn more-orders" type="button" data-act="more-orders">${t('Load older orders')}</button>` : '') : found.length > list.length ? `<button class="btn more-orders" type="button" data-act="more-orders">${t('Load older orders ({n})', { n: found.length - list.length })}</button>` : ''}</div>`;
}

function productsView() {
  if (ui.edit !== null && draft.products[ui.edit]) return productForm(ui.edit);
  const words = foldWords(ui.q);
  const list = draft.products.map((p, i) => [p, i]).filter(([p]) => (ui.cat === 'all' || p.cat === ui.cat) && matches(words, `${p.ar} ${p.en} ${p.brand || ''}`));
  return `${head(t('Products & prices'), t('{n} products. Prices are in Jordanian dinars.', { n: draft.products.length }), `<button class="btn btn-brand" type="button" data-act="add-product">${icon('plus')}<span>${t('Add product')}</span></button>`)}
    <div class="filters"><input type="search" data-ui="q" value="${esc(ui.q)}" placeholder="${t('Search products')}" aria-label="${t('Search products')}">
      <select data-ui="cat" aria-label="${t('Category')}"><option value="all">${t('All categories')}</option>${draft.categories.map((c) => `<option value="${esc(c.id)}"${ui.cat === c.id ? ' selected' : ''}>${esc(nm(c))}</option>`).join('')}</select></div>
    <div class="plist" id="plist">${list.length ? list.map(([p, i]) => productRow(p, i)).join('') : `<p class="empty">${t('No products match.')}</p>`}</div>`;
}
// The stock badge on a product's card. Tapping it opens the counts.
function stockBadge(p, i) {
  const parts = hasOptions(p) ? p.options : [p];
  const counted = parts.filter((x) => Number.isInteger(x.stock));
  const n = counted.reduce((sum, x) => sum + x.stock, 0);
  const [cls, label] = p.soldOut ? ['is-out', t('Out of stock')] : !counted.length ? ['', t('Stock not counted')] : counted.some((x) => x.stock <= LOW_STOCK) ? ['is-low', t('Low stock: {n}', { n })] : ['is-in', t('In stock: {n}', { n })];
  return `<button type="button" class="chip stock ${cls}" data-act="stock" data-i="${i}" title="${t('Edit the stock')}">${icon('box')}<span>${label}</span></button>`;
}
function productRow(p, i) {
  const cat = draft.categories.find((c) => c.id === p.cat);
  return `<article class="pcard${p.hidden ? ' is-hidden' : ''}">
    <button class="pimg" type="button" data-act="edit" data-i="${i}" aria-label="${t('Edit')}">${img(p.img)}</button>
    <div class="pmain"><b dir="auto">${esc(nm(p) || t('New product'))}</b><span class="muted">${esc(cat ? nm(cat) : '')}${p.brand ? ` · ${esc(p.brand)}` : ''}</span>
      <div class="pflags">${priced(p) ? `${manyPrices(p) ? `<small>${t('From')}</small>` : ''}<strong>${esc(money(unitPrice(p), lang))}</strong>${hasOffer(p) ? `<s>${esc(money(p.price, lang))}</s><i class="chip chip-offer" dir="ltr">-${savingPct(p)}%</i>` : ''}` : `<i class="chip">${t('Price on request')}</i>`}${stockBadge(p, i)}${p.hidden ? `<i class="chip chip-dark">${t('Hidden')}</i>` : ''}${hasOptions(p) ? `<i class="chip">${t('{n} options', { n: p.options.length })}</i>` : ''}${p.isNew ? `<i class="chip">${t('New')}</i>` : ''}</div></div>
    <div class="ptools">
      <button type="button" class="tool" data-act="edit" data-i="${i}" title="${t('Edit')}" aria-label="${t('Edit')}">${icon('edit')}</button>
      <button type="button" class="tool" data-act="toggle" data-i="${i}" data-flag="hidden" title="${t(p.hidden ? 'Show on the site' : 'Hide from the site')}" aria-label="${t(p.hidden ? 'Show on the site' : 'Hide from the site')}" aria-pressed="${!p.hidden}">${icon(p.hidden ? 'eyeOff' : 'eye')}</button>
      <button type="button" class="tool" data-act="copy" data-i="${i}" title="${t('Duplicate')}" aria-label="${t('Duplicate')}">${icon('copy')}</button>
      <button type="button" class="tool" data-act="move" data-i="${i}" data-d="-1" title="${t('Move up')}" aria-label="${t('Move up')}"${i === 0 ? ' disabled' : ''}><span class="up">${icon('chevron')}</span></button>
      <button type="button" class="tool" data-act="move" data-i="${i}" data-d="1" title="${t('Move down')}" aria-label="${t('Move down')}"${i === draft.products.length - 1 ? ' disabled' : ''}><span class="down">${icon('chevron')}</span></button>
      <button type="button" class="tool tool-danger" data-act="ask-delete" data-i="${i}" title="${t('Delete')}" aria-label="${t('Delete')}">${icon('trash')}</button>
    </div></article>`;
}
// Sizes and colours, each with its own price, offer and stock.
function optionRows(p, b) {
  return `<fieldset class="set"><legend>${t('Sizes and colours')}</legend><p class="muted">${t('Add an option when the product comes in sizes, colours or sets at different prices. The shopper picks one, and the site shows the lowest price with the word "From".')}</p>
      ${(p.options || []).map((o, k) => `<div class="optrow"><div class="two">${field(t('Option (Arabic)'), input(`${b}.options.${k}.ar`, 'dir="rtl" maxlength="60"'))}${field(t('Option (English)'), input(`${b}.options.${k}.en`, 'dir="ltr" maxlength="60"'))}</div>
        <div class="optnums">${field(t('Price (JD)'), moneyInput(`${b}.options.${k}.price`, 'placeholder="0.00"'))}${field(t('Offer price (JD)'), moneyInput(`${b}.options.${k}.offer`, 'placeholder="0.00"'))}${field(t('Stock'), countInput(`${b}.options.${k}.stock`))}<button type="button" class="tool tool-danger" data-act="del-row" data-list="${b}.options" data-k="${k}" title="${t('Remove')}" aria-label="${t('Remove')}">${icon('trash')}</button></div></div>`).join('')}
      <button class="btn btn-sm" type="button" data-act="add-option"${(p.options || []).length >= LIMITS.options ? ' disabled' : ''}>${icon('plus')}<span>${t('Add an option')}</span></button></fieldset>`;
}
// Rows of a name and a value. The buttons write the usual names in both languages.
const SPEC_NAMES = [['المقاس', 'Size'], ['المادة', 'Material'], ['اللون', 'Colour'], ['عدد القطع', 'Pieces'], ['الكفالة', 'Warranty'], ['بلد المنشأ', 'Made in']];
function specRows(p, b) {
  const rows = p.specs || [];
  const left = SPEC_NAMES.map((x, k) => [x, k]).filter(([x]) => !rows.some((r) => r.en === x[1]));
  return `<fieldset class="set"><legend>${t('Specifications')}</legend>
      ${rows.map((r, k) => `<div class="specrow">${['ar', 'valueAr', 'en', 'valueEn'].map((key) => { const label = { ar: t('Label (Arabic)'), valueAr: t('Value (Arabic)'), en: t('Label (English)'), valueEn: t('Value (English)') }[key]; return `<input type="text" data-path="${b}.specs.${k}.${key}" value="${esc(r[key] || '')}" dir="${/ar$/i.test(key) ? 'rtl' : 'ltr'}" maxlength="${key.startsWith('value') ? 160 : 60}" placeholder="${label}" aria-label="${label}">`; }).join('')}<button type="button" class="tool tool-danger" data-act="del-row" data-list="${b}.specs" data-k="${k}" title="${t('Remove')}" aria-label="${t('Remove')}">${icon('trash')}</button></div>`).join('')}
      ${rows.length >= LIMITS.specs ? '' : `<div class="btn-row">${left.map(([x, k]) => `<button class="btn btn-sm" type="button" data-act="add-spec" data-k="${k}">${icon('plus')}<span>${x[lang === 'ar' ? 0 : 1]}</span></button>`).join('')}<button class="btn btn-sm" type="button" data-act="add-spec">${icon('plus')}<span>${t('Another row')}</span></button></div>`}</fieldset>`;
}
function productForm(i) {
  const p = draft.products[i];
  const b = `products.${i}`;
  return `${head(esc(nm(p) || t('New product')), '', `<button class="btn" type="button" data-act="back">${t('Back to the list')}</button>`)}
    <section class="card form">
      <div class="photo"><div class="photo-box">${img(p.img)}</div><div>${upload(`${b}.img`, t(p.img ? 'Replace the photo' : 'Upload a photo'))}<small>${t('Square photos look best. The photo is resized in the browser before it is saved.')}</small></div></div>
      <div class="two">${field(t('Name (Arabic)'), input(`${b}.ar`, 'dir="rtl" maxlength="120"'))}${field(t('Name (English)'), input(`${b}.en`, 'dir="ltr" maxlength="120"'))}</div>
      <div class="${hasOptions(p) ? 'two' : 'four'}">${field(t('Category'), `<select data-path="${b}.cat">${draft.categories.map((c) => `<option value="${esc(c.id)}"${p.cat === c.id ? ' selected' : ''}>${esc(nm(c))}</option>`).join('')}</select>`)}
        ${hasOptions(p) ? `<div class="f"><span>${t('Price and stock')}</span><p class="muted">${t('Each option below has its own.')}</p></div>` : `${field(t('Price (JD)'), moneyInput(`${b}.price`, 'placeholder="0.00"'), t('Leave empty for "price on request".'))}
        ${field(t('Offer price (JD)'), moneyInput(`${b}.offer`, 'placeholder="0.00"'), t('Lower than the price. The old price is shown crossed out.'))}
        ${field(t('Stock'), countInput(`${b}.stock`), t('Empty: not counted. 0: out of stock.'))}`}</div>
      ${optionRows(p, b)}
      <div class="two">${field(t('Brand (optional)'), input(`${b}.brand`, 'maxlength="40" dir="auto"'), t('Named in the trademark notice in the footer.'))}${field(t('Instagram post (optional)'), `<input type="text" dir="ltr" data-path="${b}.post" data-kind="post" value="${esc(postUrl(p.post))}" placeholder="https://www.instagram.com/p/...">`)}</div>
      <div class="two">${field(t('Description (Arabic, optional)'), area(`${b}.noteAr`, 'dir="rtl" maxlength="600"'))}${field(t('Description (English, optional)'), area(`${b}.noteEn`, 'dir="ltr" maxlength="600"'))}</div>
      ${specRows(p, b)}
      <div class="ticks">${check(`${b}.hidden`, t('Show on the site'), true)}${check(`${b}.isNew`, t('Mark as new'))}</div>
      <div class="form-end"><button class="btn btn-brand" type="button" data-act="back">${t('Done')}</button><button class="btn btn-danger" type="button" data-act="ask-delete" data-i="${i}">${icon('trash')}<span>${t('Delete')}</span></button></div>
    </section>`;
}

function categoriesView() {
  const full = draft.categories.length >= LIMITS.categories;
  const nc = ui.newCat;
  const own = nc && (imageOk(nc.img) ? nc.img : (draft.products.find((p) => p.id === nc.img) || {}).img);
  return `${head(t('Categories'), t('Rename, reorder or add the sections shoppers browse. Up to {n} categories.', { n: LIMITS.categories }), nc ? '' : `<button class="btn btn-brand" type="button" data-act="new-cat"${full ? ' disabled' : ''}>${icon('plus')}<span>${t('Add category')}</span></button>`)}
    ${nc ? `<section class="card form is-new"><div class="card-head"><h2>${t('New category')}</h2></div>
      <div class="two">${field(t('Name (Arabic)'), input('@.ar', 'dir="rtl" maxlength="60"'))}${field(t('Name (English)'), input('@.en', 'dir="ltr" maxlength="60"'))}</div>
      <div class="picrow"><div class="cpic">${img(own)}</div><div class="btn-row"><button class="btn btn-sm" type="button" data-act="pick" data-for="@.img">${t('Picture from a product')}</button>${upload('@.img', t('Upload a photo'), 'btn btn-sm')}${nc.img ? `<button class="btn btn-sm btn-danger" type="button" data-act="cat-pic-off" data-for="@.img">${t('Remove the picture')}</button>` : ''}</div></div>
      <div class="btn-row end"><button class="btn" type="button" data-act="new-cat-cancel">${t('Cancel')}</button><button class="btn btn-brand" type="button" data-act="new-cat-add">${t('Add category')}</button></div></section>` : ''}
    ${draft.categories.map((c, i) => {
    const n = draft.products.filter((p) => p.cat === c.id).length;
    return `<section class="card crow"><div class="cpic">${img(categoryImage(draft, c))}</div>
        <div class="grow cfields"><div class="two">${field(t('Name (Arabic)'), input(`categories.${i}.ar`, 'dir="rtl" maxlength="60"'))}${field(t('Name (English)'), input(`categories.${i}.en`, 'dir="ltr" maxlength="60"'))}</div>
          <div class="btn-row"><button class="btn btn-sm" type="button" data-act="pick" data-for="categories.${i}.img">${t('Picture from a product')}</button>${upload(`categories.${i}.img`, t('Upload a photo'), 'btn btn-sm')}${c.img === shippedCatImg(c.id) ? '' : `<button class="btn btn-sm" type="button" data-act="cat-pic-off" data-for="categories.${i}.img">${icon('undo')}<span>${t('Original picture')}</span></button>`}</div></div>
        <div class="ctools"><span class="muted">${t('{n} products', { n })}</span>
          <button type="button" class="tool" data-act="move-cat" data-i="${i}" data-d="-1" aria-label="${t('Move up')}"${i === 0 ? ' disabled' : ''}><span class="up">${icon('chevron')}</span></button>
          <button type="button" class="tool" data-act="move-cat" data-i="${i}" data-d="1" aria-label="${t('Move down')}"${i === draft.categories.length - 1 ? ' disabled' : ''}><span class="down">${icon('chevron')}</span></button>
          <button type="button" class="tool tool-danger" data-act="ask-delete-cat" data-i="${i}" aria-label="${t('Delete')}" title="${n ? t('Move its products to another category first.') : t('Delete')}"${n || draft.categories.length < 2 ? ' disabled' : ''}>${icon('trash')}</button></div></section>`;
  }).join('')}`;
}
const shippedCatImg = (id) => (defaultContent().categories.find((c) => c.id === id) || {}).img || '';

function homeView() {
  const s = draft.settings;
  const byId = (id) => draft.products.find((p) => p.id === id);
  const auto = draft.hero.length ? [] : heroItems(draft);
  const slot = (n) => {
    const h = draft.hero[n], own = h && typeof h !== 'string', p = own ? null : byId(h) || auto[n];
    return `<div class="slot"><div class="slot-img">${own ? img(h.img) : p ? img(p.img) : `<span class="noimg">${logoMark(36)}</span>`}${h ? `<button class="tool tool-danger" type="button" data-act="hero-remove" data-n="${n}" title="${t('Remove')}" aria-label="${t('Remove')}">${icon('trash')}</button>` : ''}</div><b dir="auto">${own ? t('Uploaded picture') : p ? esc(nm(p)) : t('Empty')}</b>${!h && p ? `<i class="chip">${t('Automatic')}</i>` : ''}
        ${own ? `<select data-path="hero.${n}.id" aria-label="${t('Where the picture leads')}"><option value="">${t('Opens the shop')}</option>${draft.products.filter((x) => !x.hidden).map((x) => `<option value="${esc(x.id)}"${h.id === x.id ? ' selected' : ''}>${esc(nm(x))}</option>`).join('')}</select>` : ''}
        <div class="slot-btns"><button class="btn btn-sm" type="button" data-act="pick" data-for="hero.${n}">${t('Choose a product')}</button>${upload(`hero.${n}`, t(own ? 'Replace' : 'Upload a picture'), 'btn btn-sm')}</div></div>`;
  };
  return `${head(t('Banner & home page'), t('Choose what the home page shows first.'))}
    <section class="card"><div class="card-head"><h2>${t('Top banner: moving pictures')}</h2>${draft.hero.length ? `<button class="btn btn-sm" type="button" data-act="hero-auto">${icon('undo')}<span>${t('Back to automatic')}</span></button>` : ''}</div>
      <p class="muted">${t('Six places. Each one shows a product, or a picture you upload. While none is chosen, the banner picks the products by itself. A product that is hidden or deleted leaves its place.')}</p>
      <div class="slots">${Array.from({ length: LIMITS.hero }, (_, n) => slot(n)).join('')}</div></section>
    <section class="card"><div class="card-head"><h2>${t('Seasonal section')}</h2></div>
      <div class="two">${field(t('Category shown'), `<select data-path="settings.feature.cat">${draft.categories.map((c) => `<option value="${esc(c.id)}"${s.feature.cat === c.id ? ' selected' : ''}>${esc(nm(c))}</option>`).join('')}</select>`)}<div class="ticks">${check('settings.feature.on', t('Show this section on the home page'))}</div></div></section>
    <section class="card"><div class="card-head"><h2>${t('"Just arrived" photos')}</h2>${draft.arrivals.length >= LIMITS.arrivals ? '' : upload('arrivals.new', t('Add a photo'), 'btn btn-sm')}</div>
      <p class="muted">${t('Each photo links to its Instagram post. Shown without a name or a price.')}</p>
      <div class="arr">${draft.arrivals.map((a, i) => `<div class="arr-item"><div class="arr-img">${img(a.img)}</div><input type="text" dir="ltr" data-path="arrivals.${i}.post" data-kind="post" value="${esc(postUrl(a.post))}" placeholder="https://www.instagram.com/p/..." aria-label="${t('Instagram post (optional)')}"><button type="button" class="tool tool-danger" data-act="del-arrival" data-i="${i}" aria-label="${t('Delete')}">${icon('trash')}</button></div>`).join('')}</div></section>`;
}

// One storefront sentence, in both languages.
const textPair = (k, hint = '') => `<div class="two"><label class="f"><span>${t('Arabic')}</span><textarea rows="2" dir="rtl" maxlength="600" data-text="${esc(k)}" data-lang="ar">${esc(draft.text[k]?.ar || TEXT[k][0])}</textarea>${hint ? `<small>${hint}</small>` : ''}</label><label class="f"><span>${t('English')}</span><textarea rows="2" dir="ltr" maxlength="600" data-text="${esc(k)}" data-lang="en">${esc(draft.text[k]?.en || TEXT[k][1])}</textarea></label></div>`;
function textsView() {
  const q = ui.textQ.trim().toLowerCase();
  let keys = Object.keys(TEXT);
  if (q) keys = keys.filter((k) => `${k} ${TEXT[k][0]} ${TEXT[k][1]} ${draft.text[k]?.ar || ''} ${draft.text[k]?.en || ''}`.toLowerCase().includes(q));
  else if (ui.area === 'important') keys = IMPORTANT_TEXT;
  else if (ui.area === 'edited') keys = keys.filter((k) => draft.text[k]);
  else keys = keys.filter((k) => k.split('.')[0] === ui.area);
  const edited = Object.keys(draft.text).length;
  return `${head(t('Website texts'), t('Every sentence of the storefront in Arabic and English. Empty a box to bring back the shipped text.'), edited ? `<button class="btn" type="button" data-act="ask-restore-texts">${t('Restore all texts')}</button>` : '')}
    <div class="filters"><select data-ui="area" aria-label="${t('Page or area')}"><option value="important"${ui.area === 'important' ? ' selected' : ''}>${t('The main texts')}</option><option value="edited"${ui.area === 'edited' ? ' selected' : ''}>${t('Edited texts')} (${edited})</option>${TEXT_AREAS.map(([id, label]) => `<option value="${id}"${ui.area === id ? ' selected' : ''}>${t(label)}</option>`).join('')}</select>
      <input type="search" data-ui="textQ" value="${esc(ui.textQ)}" placeholder="${t('Search the texts')}" aria-label="${t('Search the texts')}"></div>
    <div id="tlist">${keys.length ? keys.map((k) => `<section class="card trow"><div class="trow-head"><code>${esc(k)}</code>${draft.text[k] ? `<i class="chip chip-offer">${t('Edited')}</i><button class="btn btn-sm" type="button" data-act="restore-text" data-key="${esc(k)}">${t('Restore')}</button>` : `<i class="chip">${t('Shipped text')}</i>`}</div>
      ${textPair(k)}</section>`).join('') : `<p class="empty">${t('No texts match.')}</p>`}</div>`;
}

function contactView() {
  return `${head(t('Contact & delivery'), t('What customers see on the site and in their order message.'))}
    <section class="card form"><div class="card-head"><h2>${t('Contact')}</h2></div>
      <div class="two">${field(t('Phone'), input('settings.phone', 'dir="ltr" inputmode="tel" data-kind="digits" maxlength="15"'))}${field(t('WhatsApp number with country code'), input('settings.whatsapp', 'dir="ltr" inputmode="tel" data-kind="digits" maxlength="15"'), t('Example: 962771200200. Orders are sent to this number.'))}</div>
      <div class="two">${field(t('Instagram link'), input('settings.instagram', 'dir="ltr" data-kind="url"'))}${field(t('Facebook link'), input('settings.facebook', 'dir="ltr" data-kind="url"'))}</div>
      ${field(t('Instagram followers (shown on the home page)'), input('settings.followers', 'dir="ltr" maxlength="12"'), t('Leave empty to hide the number.'))}
      <p class="muted">${t('Addresses, maps and opening hours are in')} <a class="link" href="#branches">${t('Branches')}</a></p></section>
    <section class="card form"><div class="card-head"><h2>${t('Delivery fees')}</h2></div>
      <p class="muted">${t('While a fee is empty, the site says the store confirms it. Collecting from a branch is always free. The fee is added in the bag, at the checkout, in the order message and here in Orders.')}</p>
      <div class="two">${field(t('Amman (JD)'), moneyInput('settings.delivery.amman', 'placeholder="—"'))}${field(t('Other governorates (JD)'), moneyInput('settings.delivery.other', 'placeholder="—"'))}</div>
      <div class="ticks">${check('settings.ordersOn', t('Take orders through the checkout form (off: WhatsApp button only)'))}</div></section>`;
}

function branchesView() {
  const list = draft.settings.branches;
  return `${head(t('Branches'), t('Shown on the home page, the "Visit us" page and at the checkout for collecting an order.'), `<button class="btn btn-brand" type="button" data-act="add-branch"${list.length >= LIMITS.branches ? ' disabled' : ''}>${icon('plus')}<span>${t('Add branch')}</span></button>`)}
    <section class="card form"><div class="card-head"><h2>${t('Opening hours for all branches')}</h2></div>
      <div class="two">${field(t('Opening hours (Arabic)'), input('settings.hours.ar', 'dir="rtl" maxlength="200"'))}${field(t('Opening hours (English)'), input('settings.hours.en', 'dir="ltr" maxlength="200"'))}</div></section>
    ${list.map((b, i) => { const at = `settings.branches.${i}`; return `<section class="card form"><div class="card-head"><h2>${esc(nm(b)) || t('New branch')}</h2><button class="btn btn-danger btn-sm" type="button" data-act="del-branch" data-i="${i}"${list.length < 2 ? ' disabled' : ''}>${icon('trash')}<span>${t('Remove branch')}</span></button></div>
      <div class="two">${field(t('Name (Arabic)'), input(`${at}.ar`, 'dir="rtl" maxlength="80"'))}${field(t('Name (English)'), input(`${at}.en`, 'dir="ltr" maxlength="80"'))}</div>
      <div class="two">${field(t('Address (Arabic)'), input(`${at}.addrAr`, 'dir="rtl" maxlength="200"'))}${field(t('Address (English)'), input(`${at}.addrEn`, 'dir="ltr" maxlength="200"'))}</div>
      <div class="two">${field(t('Map link'), input(`${at}.map`, 'dir="ltr" data-kind="url"'))}${field(t('Branch phone (optional)'), input(`${at}.phone`, 'dir="ltr" inputmode="tel" data-kind="digits" maxlength="15"'), t('Empty: only the shop phone is shown.'))}</div>
      <div class="two">${field(t('Its own hours (Arabic, optional)'), input(`${at}.hoursAr`, 'dir="rtl" maxlength="200"'), t('Empty: the hours above.'))}${field(t('Its own hours (English, optional)'), input(`${at}.hoursEn`, 'dir="ltr" maxlength="200"'), t('Empty: the hours above.'))}</div></section>`; }).join('')}`;
}

function campaignView() {
  const c = draft.settings.campaign, at = 'settings.campaign';
  const now = campaignState(c);
  const line = !c.on ? t('Off: nothing is shown on the site.') : !now ? t('Not shown yet: it needs a name and dates that have not passed.')
    : now.state === 'soon' ? t('Shown on the home page. Days until it starts: {n}', { n: now.left }) : now.state === 'last' ? t('Shown on the home page. Today is its last day.') : t('Shown on the home page. Days left with today: {n}', { n: now.left });
  return `${head(t('Campaign'), t('A season, a sale or a prize draw, with a countdown and its rules on the home page.'))}
    <section class="card form"><div class="ticks">${check(`${at}.on`, t('Show the campaign on the home page'))}</div>
      <p class="live${now ? ' is-on' : ''}">${icon(now ? 'check' : 'eyeOff')}<span>${line}</span></p>
      <div class="two">${field(t('Campaign name (Arabic)'), input(`${at}.ar`, 'dir="rtl" maxlength="80"'))}${field(t('Campaign name (English)'), input(`${at}.en`, 'dir="ltr" maxlength="80"'))}</div>
      <div class="two">${field(t('First day'), dateInput(`${at}.start`))}${field(t('Last day'), dateInput(`${at}.end`), t('It leaves the site by itself after this day.'))}</div></section>
    <section class="card form"><div class="card-head"><h2>${t('Terms of the campaign')}</h2></div>
      <div class="three">${field(t('Minimum invoice (JD, optional)'), moneyInput(`${at}.minimum`, 'placeholder="—"'))}
        ${field(t('Branch of the prize draw'), `<select data-path="${at}.branch"><option value="">${t('No draw')}</option>${draft.settings.branches.map((b) => `<option value="${esc(b.id)}"${c.branch === b.id ? ' selected' : ''}>${esc(nm(b))}</option>`).join('')}</select>`)}
        ${field(t('Approval number (optional)'), input(`${at}.approval`, 'dir="ltr" maxlength="60"'), t('The number of the official approval for a prize draw, if one was issued.'))}</div>
      <div class="two">${field(t('Rules (Arabic)'), area(`${at}.rulesAr`, 'dir="rtl" rows="5" maxlength="1500"'), t('One rule on each line.'))}${field(t('Rules (English)'), area(`${at}.rulesEn`, 'dir="ltr" rows="5" maxlength="1500"'), t('One rule on each line.'))}</div></section>`;
}

// The words for a colour choice that would be hard to read (the rule itself is in shared/theme.js).
function lookProblem() {
  const at = themeProblem(draft.settings.theme);
  return at === 'ink' ? t('The text colour is too close to the background or the cards. Choose a darker text or lighter grounds.')
    : at === 'brandOnBg' ? t('The main colour is too close to the background or the cards. Choose colours further apart.')
      : at ? t('The main colour is too light for the white words on the buttons. Choose a darker one.') : '';
}
function lookView() {
  const th = draft.settings.theme, at = 'settings.theme';
  const changed = JSON.stringify(th) !== JSON.stringify(THEME);
  const color = (key, label) => `<div class="f"><span>${label}</span><div class="colorin"><input type="color" data-path="${at}.${key}" data-kind="color" value="${esc(th[key])}" aria-label="${label}"><input type="text" dir="ltr" data-path="${at}.${key}" data-kind="color" value="${esc(th[key])}" maxlength="7" aria-label="${label}"></div></div>`;
  const choice = (key, value, label) => `<label class="choice"><input type="radio" name="${key}" data-path="${at}.${key}" value="${value}"${th[key] === value ? ' checked' : ''}><span class="c-${key}-${value}">${label}</span></label>`;
  const corner = { round: t('Round'), soft: t('Soft'), square: t('Square') }, size = { normal: t('Normal'), large: t('Larger') };
  return `${head(t('Appearance & images'), t('The colours, corners, text size and logo of the site.'), changed ? `<button class="btn" type="button" data-act="look-reset">${icon('undo')}<span>${t('Back to the original look')}</span></button>` : '')}
    <section class="card form"><div class="card-head"><h2>${t('Colours')}</h2></div>
      <div class="four">${color('brand', t('Main colour'))}${color('bg', t('Background'))}${color('ink', t('Text'))}${color('card', t('Cards'))}</div>
      <p class="muted">${t('The other shades are worked out from these four. A choice that would make words hard to read is not saved.')}</p>
      <div class="sample" id="look-sample" aria-hidden="true"><div class="sample-card"><b>${t('Coffee set')}</b><span>${t('A sample of the text on a card')}</span><i>12 JD</i><em>${t('Add to bag')}</em></div></div>
      <p class="sample-bad" id="look-bad" role="status" hidden></p></section>
    <section class="card form"><div class="card-head"><h2>${t('Shape and text size')}</h2></div>
      <div class="two"><fieldset class="set-bare"><legend>${t('Corners of buttons and cards')}</legend><div class="choices">${Object.keys(CORNERS).map((k) => choice('corners', k, corner[k])).join('')}</div></fieldset>
        <fieldset class="set-bare"><legend>${t('Text size')}</legend><div class="choices">${Object.keys(TEXT_SIZES).map((k) => choice('text', k, size[k])).join('')}</div></fieldset></div></section>
    <section class="card form"><div class="card-head"><h2>${t('Logo')}</h2></div>
      <div class="photo"><div class="photo-box is-logo">${th.logo ? img(th.logo) : logoMark(96)}</div><div><div class="btn-row">${upload(`${at}.logo`, t(th.logo ? 'Replace' : 'Upload the logo'))}${th.logo ? `<button class="btn btn-danger" type="button" data-act="logo-off">${t('Remove')}</button>` : ''}</div><small>${t('The square mark beside the store’s name, on the opening doors and in the footer. PNG with a clear background looks best.')}</small></div></div></section>
    <section class="card form"><div class="card-head"><h2>${t('Other images')}</h2></div>
      <div class="btn-row"><a class="btn" href="#home">${icon('image')}<span>${t('Banner pictures')}</span></a><a class="btn" href="#categories">${icon('grid')}<span>${t('Category pictures')}</span></a><a class="btn" href="#products">${icon('tag')}<span>${t('Product photos')}</span></a></div></section>`;
}
// The sample shows the draft's colours at once, before anything is saved.
function paintSample() {
  const box = document.getElementById('look-sample');
  if (!box) return;
  const th = draft.settings.theme;
  box.removeAttribute('style');
  for (const [name, value] of Object.entries(themeVars(th))) box.style.setProperty(name, value);
  const bad = document.getElementById('look-bad');
  bad.innerHTML = lookProblem(); bad.hidden = !bad.innerHTML;
}

// The alert form's own values. They never enter the draft, so no file can carry them.
const alertForm = () => { const on = alertsState(); ui.alerts ||= { channel: on?.channel || 'telegram', token: '', chatId: on?.chatId || '', phone: on?.phone || '', apikey: '', chats: null, note: null }; return ui.alerts; };
function alertsCard() {
  const on = alertsState(), a = alertForm();
  const box = (key, label, extra = '', hint = '') => field(label, `<input type="${key === 'token' || key === 'apikey' ? 'password' : 'text'}" dir="ltr" autocomplete="off" spellcheck="false" data-alert="${key}" value="${esc(a[key])}" ${extra}>`, hint);
  const kept = on && on.channel === a.channel;
  return `<section class="card form" id="alerts"><div class="card-head"><h2>${t('Order alerts')}</h2><i class="chip${on ? ' st-delivered' : ''}">${on ? t('On') : t('Off')}</i></div>
      <p class="muted">${t('A message to the shop’s phone with each order. Without a server it is sent only for orders prepared in this same browser, so use it to try the idea. When the site gets a server, every customer’s order sends one.')}</p>
      ${field(t('Send through'), `<select data-alert="channel"><option value="telegram"${a.channel === 'telegram' ? ' selected' : ''}>${t('Telegram bot (free)')}</option><option value="whatsapp"${a.channel === 'whatsapp' ? ' selected' : ''}>${t('WhatsApp through CallMeBot')}</option></select>`)}
      ${a.channel === 'telegram' ? `<ol class="how"><li>${t('In Telegram open @BotFather, send /newbot and follow it, then copy the token here.')}</li><li>${t('Open the new bot, press Start and send it any message.')}</li><li>${t('Press "Find my chat ID" and choose your name.')}</li></ol>
        <div class="two">${box('token', t('Bot token'), kept ? `placeholder="${t('Saved. Type a new one to change it.')}"` : 'placeholder="123456789:ABC..."')}${box('chatId', t('Chat ID'), 'inputmode="numeric" maxlength="21"')}</div>
        ${a.chats ? `<div class="btn-row">${a.chats.map((c) => `<button class="btn btn-sm" type="button" data-act="alert-chat" data-id="${esc(c.id)}"><span dir="auto">${esc(c.name)}</span></button>`).join('')}</div>` : ''}`
    : `<p class="muted">${t('CallMeBot gives each number its own key: follow the steps on callmebot.com, then write the number and the key here.')}</p>
        <div class="two">${box('phone', t('WhatsApp number with country code'), 'inputmode="tel" maxlength="20" placeholder="962790000000"')}${box('apikey', t('CallMeBot key'), kept ? `placeholder="${t('Saved. Type a new one to change it.')}"` : '')}</div>`}
      ${a.note ? `<p class="live${a.note.ok ? ' is-on' : ' is-bad'}" role="status">${a.note.html}</p>` : ''}
      <div class="btn-row">${a.channel === 'telegram' ? `<button class="btn" type="button" data-act="alert-find">${icon('search')}<span>${t('Find my chat ID')}</span></button>` : ''}<button class="btn btn-brand" type="button" data-act="alert-save">${t('Save the alerts')}</button>${on ? `<button class="btn" type="button" data-act="alert-test">${icon('send')}<span>${t('Send a test message')}</span></button><button class="btn btn-danger" type="button" data-act="alert-off">${t('Turn off')}</button>` : ''}</div>
      <p class="muted">${t('The token stays in this browser only. It is not in the site file, the backup or the page.')}</p></section>`;
}
// The live copy's section is drawn by live-panel.js. The other copies show the same cards as pictures, and the
// Telegram message that works in this one browser.
const alertsView = () => `${head(t('Alerts & email'), t('Hear about each new order on your phone or by email. The Orders page always has the full list.'))}<div id="reach"></div>${LIVE ? '' : alertsCard()}`;
function sampleAlert(l) {
  const [a, b] = draft.products.filter((p) => !p.hidden && priced(p)); const sum = [a, b].filter(Boolean).reduce((n, p) => n + unitPrice(p), 0);
  return l === 'ar' ? `<b>طلب جديد <bdi dir="ltr">RH-1042</bdi></b><span>قطعتان · ${esc(money(sum, 'ar'))} · توصيل</span>` : `<b>New order RH-1042</b><span>2 pieces · ${esc(money(sum, 'en'))} · delivery</span>`;
}
function settingsView() {
  const s = draft.settings;
  const track = (key, label, sample, hint) => field(label, input(`settings.tracking.${key}`, `dir="ltr" data-kind="track" maxlength="64" placeholder="${sample}" autocomplete="off" spellcheck="false"`), hint);
  return `${head(t('Settings'), t('Set once, then leave.'))}
    ${LIVE ? `<section class="card form"><div class="card-head"><h2>${t('Backup')}</h2></div>
      <p class="muted">${t('The backup holds the products, prices, texts and settings, not the orders. Keep a copy before a big change.')}</p>
      <div class="btn-row"><button class="btn" type="button" data-act="backup">${icon('download')}<span>${t('Download a backup')}</span></button><label class="btn">${icon('upload')}<span>${t('Open a backup')}</span><input type="file" accept="application/json,.json" data-import></label></div></section>` : `<section class="card form"><div class="card-head"><h2>${t('Publish and backup')}</h2></div>
      <p class="muted">${t('This site has no server yet. "Save preview" changes what this browser shows. To change the site for everyone: download the site file, then upload it to the hosting folder beside index.html (it replaces the older content.json).')}</p>
      <div class="btn-row"><button class="btn btn-brand" type="button" data-act="export">${icon('download')}<span>${t('Download the site file')}</span></button></div>
      <p class="muted">${t('The backup keeps everything, uploaded photos and stock counts too. Downloading it publishes nothing. The site file leaves the stock counts out, because anyone can open it.')}</p>
      <div class="btn-row"><button class="btn" type="button" data-act="backup">${icon('download')}<span>${t('Download a backup')}</span></button><label class="btn">${icon('upload')}<span>${t('Open a backup or a site file')}</span><input type="file" accept="application/json,.json" data-import></label><button class="btn btn-danger" type="button" data-act="ask-reset">${t('Remove the preview from this browser')}</button></div></section>`}
    <section class="card form"><div class="card-head"><h2>${t('Home presentation')}</h2></div>
      <div class="ticks col">${check('settings.motion.doors', t('Two doors open each time the site is opened'))}${check('settings.motion.banner', t('The banner moves on its own (off: it waits until the visitor presses play)'))}</div></section>
    <section class="card form"><div class="card-head"><h2>${t('Google measurement')}</h2><i class="chip${s.tracking.gaId || s.tracking.adsId ? ' st-delivered' : ''}">${s.tracking.gaId || s.tracking.adsId ? t('On') : t('Off')}</i></div>
      <p class="muted">${t('Empty: nothing is asked of Google. With an ID, the hosted site asks each visitor first, and measures only those who accept. A name, number or address is never sent.')}</p>
      <div class="two">${track('gaId', t('Google Analytics ID'), 'G-XXXXXXX')}${track('adsId', t('Google Ads ID'), 'AW-123456789')}</div>
      <div class="two">${track('adsOrderLabel', t('Conversion label: order'), 'AbC-D_efG', t('Counts an order made at the checkout.'))}${track('adsContactLabel', t('Conversion label: contact'), 'AbC-D_efG', t('Counts a tap on WhatsApp or the phone.'))}</div></section>
    <section class="card form"><div class="card-head"><h2>${t('Prices note')}</h2></div>
      ${textPair('footer.prices', t('The line about prices at the bottom of every page.'))}</section>
    <section class="card form"><div class="card-head"><h2>${t('Admin button on the site')}</h2></div>
      <div class="ticks">${check('settings.adminLink', t('Show the "Admin panel" button at the top of every page'))}</div>
      <p class="muted">${t('Turn it off when customers start using the site. The small link at the bottom of the page stays.')}</p></section>
    <section class="card form"><div class="card-head"><h2>${t('Concept notice')}</h2></div>
      <div class="ticks">${check('settings.concept', t('Show the "concept preview" bar at the top of every page'))}</div>
      <p class="muted">${t('While it is on, the pages also ask search engines to stay out. Turn it off only when the store adopts the site.')}</p></section>
    <section class="card form"><div class="card-head"><h2>${t('Announcement bar')}</h2></div>
      <div class="ticks">${check('settings.announce.on', t('Show an announcement above the header'))}</div>
      <div class="two">${field(t('Text (Arabic)'), input('settings.announce.ar', 'dir="rtl" maxlength="160"'))}${field(t('Text (English)'), input('settings.announce.en', 'dir="ltr" maxlength="160"'))}</div></section>
    ${LIVE ? '<div id="password"></div>' : `<section class="card form"><div class="card-head"><h2>${t('Password')}</h2></div>
      <p class="muted">${t('This panel changes nothing on a server, so it has no password of its own. On the hosting, protect the admin folder with a password from the hosting panel; the hosting guide shows how. A sign-in and "Change password" come with the server.')}</p></section>`}`;
}

function modal() {
  const m = ui.modal;
  const box = (title, body, wide = '') => `<div class="modal" role="dialog" aria-modal="true" aria-label="${title}"><div class="modal-box${wide}"><div class="card-head"><h2>${title}</h2><button type="button" class="tool" data-act="modal-close" aria-label="${t('Close')}">${icon('close')}</button></div>${body}</div></div>`;
  if (m.kind === 'pick') {
    // Grouped by category; a category's own products come first when its picture is being chosen.
    const list = draft.products.filter((p) => p.img && (m.for.startsWith('hero') ? !p.hidden : true));
    const own = m.for.startsWith('categories.') ? draft.categories[m.for.split('.')[1]].id : '';
    const groups = [...draft.categories].sort((a, b) => (b.id === own) - (a.id === own)).map((c) => [c, list.filter((p) => p.cat === c.id)]).filter(([, items]) => items.length);
    return box(t('Choose a product'), groups.map(([c, items]) => `<h3>${esc(nm(c))}</h3><div class="pickgrid">${items.map((p) => `<button type="button" data-act="pick-set" data-id="${esc(p.id)}">${img(p.img)}<span dir="auto">${esc(nm(p))}</span></button>`).join('')}</div>`).join(''), ' wide');
  }
  if (m.kind === 'stock') {
    const p = draft.products[m.i], b = `products.${m.i}`;
    return box(t('Stock'), `<p dir="auto">${esc(nm(p) || t('New product'))}</p>
      <div class="stockrows">${hasOptions(p) ? p.options.map((o, k) => field(esc(nm(o)) || t('Option'), countInput(`${b}.options.${k}.stock`))).join('') : field(t('Pieces in stock'), countInput(`${b}.stock`))}</div>
      <p class="muted">${t('Empty: not counted. 0: out of stock.')} ${t('Customers see "out of stock", never the count.')}</p><div class="btn-row end"><button class="btn btn-brand" type="button" data-act="modal-close">${t('Done')}</button></div>`);
  }
  return `<div class="modal" role="alertdialog" aria-modal="true" aria-label="${m.title}"><div class="modal-box"><h2>${m.title}</h2><p>${m.text}</p><div class="btn-row end"><button class="btn" type="button" data-act="modal-close">${t('Cancel')}</button><button class="btn btn-danger" type="button" data-act="modal-yes">${m.yes}</button></div></div></div>`;
}
function redrawRow(i) {
  const old = root.querySelector(`.pcard [data-act="stock"][data-i="${i}"]`)?.closest('.pcard');
  if (old) old.outerHTML = productRow(draft.products[i], i);
}

// The accounts customers made. The live copy asks the server; the others show this browser's own.
const customers = { api: LIVE ? window.ShopperAdmin.live : window.ShopperDemo('rangehome:shoppers', () => db.get('orders', []), mine), lang: () => lang, date: dateTime, cls: { button: 'btn btn-danger', ghost: 'btn' }, signedOut: () => Panel.onLost() };
const VIEWS = { overview, orders: ordersView, customers: () => '<div id="customers"></div>', products: productsView, campaign: campaignView, branches: branchesView, home: homeView, categories: categoriesView, texts: textsView, contact: contactView, look: lookView, alerts: alertsView, settings: settingsView };
// On narrow screens the menu is a row that scrolls: the open section stays in view.
function showTab() {
  const row = root.querySelector('.side'), now = row?.querySelector('[aria-current]');
  if (now) row.scrollLeft += now.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - now.offsetWidth) / 2;
}
// The typeface arrives after the first drawing and changes how wide the row is.
document.fonts?.addEventListener?.('loadingdone', showTab);
function render() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = lang === 'ar' ? 'لوحة التحكم | رينج هوم' : 'Admin panel | Range Home';
  root.innerHTML = shell((VIEWS[tab] || overview)());
  showTab();
  if (tab === 'look') paintSample();
  if (tab === 'customers') window.ShopperAdmin.place(document.getElementById('customers'), customers);
  if (tab === 'alerts' && Panel) Panel.alerts(document.getElementById('reach'), { lang: () => lang, logo: '../assets/brand/admin-192.png', sample: sampleAlert });
  if (tab === 'settings' && LIVE) Panel.passwordCard(document.getElementById('password'), { lang: () => lang });
  if (LIVE) { const n = freshCount(); Panel.count(n); if (n) document.title = `(${n}) ${document.title}`; }
}
function say(kind, html) { ui.msg = { kind, html }; }
const ask = (title, text, yes, run) => { ui.modal = { kind: 'ask', title, text, yes, run }; render(); root.querySelector('.modal .btn')?.focus(); };

// ---------- photos ----------
// The picture is made smaller here, before it is kept. Browsers that cannot write WebP get JPEG on a
// white ground; a logo gets PNG instead, so that it keeps its see-through parts.
async function shrink(file, logo = false) {
  const bitmap = await new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = reject; im.src = URL.createObjectURL(file); });
  try {
    for (const [side, quality] of logo ? [[320, 0.92], [200, 0.9]] : [[900, 0.84], [800, 0.78], [640, 0.74], [520, 0.7]]) {
      const scale = Math.min(1, side / Math.max(bitmap.naturalWidth, bitmap.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(bitmap.naturalHeight * scale));
      const pen = canvas.getContext('2d');
      pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      let data = canvas.toDataURL('image/webp', quality);
      if (!data.startsWith('data:image/webp')) {
        if (logo) data = canvas.toDataURL('image/png');
        else { pen.globalCompositeOperation = 'destination-over'; pen.fillStyle = '#fff'; pen.fillRect(0, 0, canvas.width, canvas.height); data = canvas.toDataURL('image/jpeg', quality); }
      }
      if (LIVE) { const kept = await keep(data); if (kept) return kept; } else if (imageOk(data)) return data;
    }
  } finally { URL.revokeObjectURL(bitmap.src); }
  throw new Error('too-big');
}

// Live: the picture goes to the server at once, and the draft keeps only its address.
async function keep(data) {
  const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  if (bytes.length > LIMITS.photoBytes) return '';
  const blob = new Blob([bytes], { type: data.slice(5, data.indexOf(';')) });
  const r = await Panel.photo(blob);
  if (Panel.lost(r)) throw new Error('signed-out');
  if (!r.ok) throw new Error(r.error || 'server');
  uploaded.set(r.img, URL.createObjectURL(blob));
  return r.img;
}

// ---------- events ----------
function newId(prefix, list) { let n = list.length + 1; while (list.some((x) => x.id === `${prefix}-${n}`)) n += 1; return `${prefix}-${n}`; }
// Only the alerts card is drawn again, so that unsaved fields elsewhere keep their red marks and the page does not jump.
function redrawAlerts() { const box = document.getElementById('alerts'); if (box) box.outerHTML = alertsCard(); }
function save() {
  const list = problems();
  if (list.length) { say('bad', `<b>${t('Fix these before saving:')}</b><ul>${list.map((x) => `<li>${x}</li>`).join('')}</ul>`); render(); return false; }
  if (LIVE) { publish(); return true; }
  const clean = cleanContent(draft);
  if (!db.set('content', clean)) { say('bad', t('This browser has no room left to save the preview. Remove some uploaded photos, or download the site file instead.')); render(); return false; }
  draft = clean; baseline = JSON.stringify(clean); dirty = false; source = 'browser';
  say('ok', `${t('Saved. The storefront in this browser now shows these changes.')} <a href="../index.html" target="_blank" rel="noopener">${t('View the site')}</a>`);
  render(); return true;
}
// Live: everyone sees the change. The version keeps two open panels from writing over each other.
async function publish() {
  if (server.busy) return;
  const sent = cleanContent(draft); const was = JSON.stringify(draft);
  server.busy = true; render();
  const r = await Panel.publish(sent, server.version);
  server.busy = false;
  if (Panel.lost(r)) return;
  if (r.ok) {
    server.version = r.version; baseline = JSON.stringify(r.content);
    if (JSON.stringify(draft) === was) { draft = cleanContent(r.content); baseline = JSON.stringify(draft); dirty = false; }
    say('ok', `${t('Published. Every visitor sees these changes now.')} <a href="/" target="_blank" rel="noopener">${t('View the site')}</a>`);
  } else say('bad', r.error === 'conflict' ? t('Someone published from another window. Download a backup of your changes, reload the page, then make them again.') : r.error === 'photo-inline' ? t('This draft carries photos inside it, from a backup of the demo. Upload them again, then publish.') : esc(Panel.failure(r)));
  render();
}
const PAGE_OF = () => ({ status: ui.orders === 'all' ? '' : ui.orders, q: ui.orderQ.trim() });
let asked = 0;
async function loadOrders({ older = false, quiet = false } = {}) {
  const turn = (asked += 1);
  const r = await Panel.orders({ ...PAGE_OF(), before: older ? server.orders.at(-1)?.seq || 0 : 0 });
  if (turn !== asked || Panel.lost(r)) return;
  if (!r.ok) { if (!quiet) { server.wrong = esc(Panel.failure(r)); if (tab === 'orders') render(); } return; }
  const was = JSON.stringify([server.orders, server.counts, server.more]);
  const typed = root.querySelector('.order [data-field=note]:focus');
  if (older) server.orders = [...server.orders, ...r.orders]; else if (quiet && server.orders.length > r.orders.length && r.more) server.orders = [...r.orders, ...server.orders.filter((o) => o.seq < r.orders.at(-1).seq)]; else server.orders = r.orders;
  server.counts = r.counts; server.wrong = '';
  if (older || !quiet || server.orders.length <= r.orders.length) server.more = r.more;
  if (was === JSON.stringify([server.orders, server.counts, server.more]) || typed || ui.modal) return; // a note being written is not interrupted
  if (['overview', 'orders'].includes(tab)) redrawOrders(); else redrawFresh();
}
// The page is drawn again without moving, and the search box keeps its cursor.
function redrawOrders() {
  const box = document.activeElement; const at = box?.dataset?.ui === 'orderQ' ? [box.selectionStart, box.selectionEnd] : null; const y = window.scrollY;
  render(); window.scrollTo(0, y);
  if (at) { const again = root.querySelector('[data-ui=orderQ]'); again?.focus(); again?.setSelectionRange(...at); }
}
// Elsewhere only the number in the menu changes, so nothing being typed is lost.
function redrawFresh() {
  const n = freshCount(); const link = root.querySelector('.side a[href="#orders"]'); if (!link) return;
  link.querySelector('.pill')?.remove(); if (n) link.insertAdjacentHTML('beforeend', `<b class="pill">${n}</b>`);
  Panel.count(n); document.title = document.title.replace(/^\(\d+\) /, ''); if (n) document.title = `(${n}) ${document.title}`;
}
async function changeOrder(no, change) {
  const r = await Panel.changeOrder(no, change);
  if (Panel.lost(r)) return;
  if (r.ok) { const o = server.orders.find((x) => x.no === no); if (o) { if (change.status && change.status !== o.status) { server.counts[o.status] = Math.max(0, (server.counts[o.status] || 1) - 1); server.counts[r.now] = (server.counts[r.now] || 0) + 1; } o.status = r.now; o.note = r.note; } } else say('bad', esc(Panel.failure(r)));
  if (change.status || !r.ok) redrawOrders();
}
async function removeOrder(no) {
  const r = await Panel.deleteOrder(no);
  if (Panel.lost(r)) return;
  if (r.ok || r.error === 'not-found') { ui.open = null; await loadOrders(); say('ok', t('The order was deleted.')); } else say('bad', esc(Panel.failure(r)));
  render();
}
// "#orders/RH-1042" comes from an alert: that order opens on its own.
async function openOrder(no) {
  if (!no) { if (tab !== 'orders') location.hash = '#orders'; else loadOrders(); return; }
  if (location.hash !== `#orders/${no}`) history.replaceState(null, '', `#orders/${no}`);
  tab = 'orders'; ui.orders = 'all'; ui.orderQ = ''; ui.open = no; ui.modal = null; ui.msg = null;
  await loadOrders();
  if (!server.orders.some((o) => o.no === no)) { ui.orderQ = no; await loadOrders(); }
  render(); root.querySelector('.order.is-open')?.scrollIntoView({ block: 'start' });
}
// Puts a product or a picture in one of the banner's places. A product stands in one place only.
function setHero(n, value) {
  const next = Array.from({ length: LIMITS.hero }, (_, k) => (k === n ? value : draft.hero[k] === value ? null : draft.hero[k] || null));
  draft.hero = next.filter(Boolean);
  markDirty();
}
function download(data, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const ACTIONS = {
  save, lang() { lang = lang === 'ar' ? 'en' : 'ar'; db.set('adminLang', lang); render(); },
  discard() { draft = JSON.parse(baseline); dirty = false; ui.edit = null; ui.newCat = null; ui.msg = null; render(); },
  'msg-close'() { ui.msg = null; render(); }, 'modal-close'() { ui.modal = null; render(); },
  'modal-yes'() { const run = ui.modal.run; ui.modal = null; run(); render(); },
  orders(el) { ui.orders = el.dataset.v; ui.open = null; ui.orderMax = 20; render(); if (LIVE) loadOrders(); },
  'more-orders'() { if (LIVE) { loadOrders({ older: true }); return; } ui.orderMax += 20; render(); },
  async 'sign-out'() { const go = async () => { await Panel.leave(); dirty = false; location.reload(); }; if (dirty) ask(t('Sign out?'), t('Changes that were not published are lost.'), t('Sign out'), go); else go(); },
  'open-order'(el) { ui.open = ui.open === el.dataset.no ? null : el.dataset.no; render(); },
  'ask-delete-order'(el) { const no = el.dataset.no; ask(t('Delete this order?'), t(LIVE ? 'Order {no} will be deleted from the site. This cannot be undone.' : 'Order {no} will be removed from this browser. This cannot be undone.', { no }), t('Delete'), () => { if (LIVE) { removeOrder(no); return; } db.set('orders', orders().filter((o) => o.no !== no)); ui.open = null; }); },
  edit(el) { ui.edit = Number(el.dataset.i); render(); window.scrollTo(0, 0); }, back() { ui.edit = null; render(); },
  'add-product'() {
    if (draft.products.length >= LIMITS.products) return;
    const cat = ui.cat !== 'all' ? ui.cat : draft.categories[0].id;
    draft.products.unshift({ id: newId('item', draft.products), cat, ar: '', en: '', price: null, offer: null, img: '', post: '', date: '', hidden: true });
    ui.edit = 0; ui.q = ''; markDirty(); render();
  },
  stock(el) { ui.modal = { kind: 'stock', i: Number(el.dataset.i) }; render(); root.querySelector('.modal input')?.focus(); },
  'add-option'() {
    const p = draft.products[ui.edit];
    // The first option takes over the product's own price and stock.
    const first = hasOptions(p) ? { price: null, offer: null } : { price: p.price, offer: p.offer, ...(Number.isInteger(p.stock) ? { stock: p.stock } : {}) };
    p.options = [...(p.options || []), { id: newId('o', p.options || []), ar: '', en: '', ...first }];
    syncProduct(p); markDirty(); render(); [...root.querySelectorAll('.optrow')].pop()?.querySelector('input').focus();
  },
  'add-spec'(el) {
    const p = draft.products[ui.edit], known = SPEC_NAMES[el.dataset.k];
    p.specs = [...(p.specs || []), { ar: known ? known[0] : '', en: known ? known[1] : '', valueAr: '', valueEn: '' }];
    markDirty(); render(); [...root.querySelectorAll('.specrow')].pop()?.querySelectorAll('input')[known ? 1 : 0].focus();
  },
  'del-row'(el) {
    const [, i, key] = el.dataset.list.split('.'), p = draft.products[i];
    const [gone] = p[key].splice(Number(el.dataset.k), 1);
    if (!p[key].length) { delete p[key]; if (key === 'options') { p.price = gone.price; p.offer = gone.offer; if (Number.isInteger(gone.stock)) p.stock = gone.stock; } }
    syncProduct(p); markDirty(); render();
  },
  copy(el) { const i = Number(el.dataset.i); if (draft.products.length >= LIMITS.products) return; const c = JSON.parse(JSON.stringify(draft.products[i])); c.id = newId('item', draft.products); c.hidden = true; draft.products.splice(i + 1, 0, c); markDirty(); render(); },
  toggle(el) { const p = draft.products[Number(el.dataset.i)]; if (p[el.dataset.flag]) delete p[el.dataset.flag]; else p[el.dataset.flag] = true; markDirty(); render(); },
  move(el) { const i = Number(el.dataset.i), j = i + Number(el.dataset.d); if (j < 0 || j >= draft.products.length) return; [draft.products[i], draft.products[j]] = [draft.products[j], draft.products[i]]; markDirty(); render(); },
  'ask-delete'(el) { const i = Number(el.dataset.i); const p = draft.products[i]; ask(t('Delete this product?'), t('{name} will be removed from the draft.', { name: nm(p) || t('New product') }), t('Delete'), () => { draft.products.splice(i, 1); draft.hero = draft.hero.filter((h) => h !== p.id); draft.hero.forEach((h) => { if (h.id === p.id) h.id = ''; }); ui.edit = null; markDirty(); }); },
  'new-cat'() { ui.newCat = { ar: '', en: '', img: '' }; render(); root.querySelector('.is-new input')?.focus(); },
  'new-cat-cancel'() { ui.newCat = null; render(); },
  'new-cat-add'() {
    const { ar, en, img: pic } = ui.newCat;
    if (!ar.trim() && !en.trim()) { say('bad', t('Write the name of the category first.')); render(); return; }
    draft.categories.push({ id: newId('cat', draft.categories), ar: ar.trim() || en.trim(), en: en.trim() || ar.trim(), img: pic });
    ui.newCat = null; ui.msg = null; markDirty(); render();
  },
  'cat-pic-off'(el) { const [, i] = el.dataset.for.split('.'); setPath(el.dataset.for, el.dataset.for.startsWith('@') ? '' : shippedCatImg(draft.categories[i].id)); render(); },
  'move-cat'(el) { const i = Number(el.dataset.i), j = i + Number(el.dataset.d); if (j < 0 || j >= draft.categories.length) return; [draft.categories[i], draft.categories[j]] = [draft.categories[j], draft.categories[i]]; markDirty(); render(); },
  'ask-delete-cat'(el) { const i = Number(el.dataset.i); const c = draft.categories[i]; ask(t('Delete this category?'), t('{name} will be removed from the draft.', { name: nm(c) }), t('Delete'), () => { draft.categories.splice(i, 1); if (draft.settings.feature.cat === c.id) draft.settings.feature.cat = draft.categories[0].id; markDirty(); }); },
  pick(el) { ui.modal = { kind: 'pick', for: el.dataset.for }; render(); },
  'pick-set'(el) {
    const target = ui.modal.for; ui.modal = null;
    if (target.startsWith('hero.')) setHero(Number(target.split('.')[1]), el.dataset.id); else setPath(target, el.dataset.id);
    render();
  },
  'hero-auto'() { draft.hero = []; markDirty(); render(); },
  'hero-remove'(el) { draft.hero.splice(Number(el.dataset.n), 1); markDirty(); render(); },
  'del-arrival'(el) { draft.arrivals.splice(Number(el.dataset.i), 1); markDirty(); render(); },
  'restore-text'(el) { delete draft.text[el.dataset.key]; markDirty(); render(); },
  'ask-restore-texts'() { ask(t('Restore all texts?'), t('Every edited text goes back to the shipped wording.'), t('Restore'), () => { draft.text = {}; markDirty(); }); },
  'add-branch'() { draft.settings.branches.push({ id: newId('branch', draft.settings.branches), ar: 'فرع جديد', en: 'New branch', addrAr: '', addrEn: '', map: '', phone: '', hoursAr: '', hoursEn: '' }); markDirty(); render(); },
  'del-branch'(el) { const [gone] = draft.settings.branches.splice(Number(el.dataset.i), 1); if (draft.settings.campaign.branch === gone.id) draft.settings.campaign.branch = ''; markDirty(); render(); },
  export() {
    const list = problems();
    if (list.length) { say('bad', `<b>${t('Fix these before saving:')}</b><ul>${list.map((x) => `<li>${x}</li>`).join('')}</ul>`); render(); return; }
    download(publicContent(cleanContent(draft)), 'content.json');
    say('ok', t('The site file was downloaded as content.json. Upload it beside index.html to publish it.')); render();
  },
  backup() {
    download(cleanContent(draft), `range-home-backup-${new Date().toISOString().slice(0, 10)}.json`);
    say('ok', t('The backup was downloaded. Keep it somewhere safe; it is not for uploading.')); render();
  },
  'look-reset'() { draft.settings.theme = { ...THEME }; markDirty(); render(); },
  'logo-off'() { setPath('settings.theme.logo', ''); render(); },
  async 'alert-find'(el) {
    const a = alertForm();
    el.disabled = true;
    const { chats, error } = await findChats(a.token);
    a.chats = chats?.length ? chats : null;
    a.note = chats?.length ? { ok: true, html: t('Choose the chat that should receive the orders:') }
      : { html: error === 'token' ? t('The token is not right. Copy it again from @BotFather.') : error === 'busy' ? t('Another program is reading this bot. Make a new bot for the shop, or type the chat ID by hand.') : error ? t('Telegram did not answer. Check the internet and try again.') : t('No messages yet. Open the bot in Telegram, press Start, send it a word, then try again.') };
    redrawAlerts();
  },
  'alert-chat'(el) { const a = alertForm(); a.chatId = el.dataset.id; a.chats = null; a.note = { ok: true, html: t('Chosen. Now press "Save the alerts".') }; redrawAlerts(); },
  'alert-save'() {
    const a = alertForm();
    const ok = saveAlerts(a);
    a.note = ok ? { ok, html: t('Saved in this browser. Send a test message to be sure it arrives.') } : { html: a.channel === 'telegram' ? t('The bot token or the chat ID is not right.') : t('The number or the key is not right.') };
    if (ok) { a.token = ''; a.apikey = ''; a.chats = null; }
    redrawAlerts();
  },
  async 'alert-test'(el) {
    const a = alertForm();
    el.disabled = true;
    const { status, reason } = await testAlert('رينج هوم: رسالة تجربة لتنبيهات الطلبات. مع كل طلب تصلك رسالة فيها المنتجات والمجموع ورقم الزبون.');
    a.note = status === 'delivered' ? { ok: true, html: t('Telegram accepted the message. Look at your phone.') } : status === 'sent' ? { ok: true, html: t('Sent to CallMeBot. The browser cannot see its answer, so look at your phone.') }
      : { html: reason === 'token' ? t('The token is not right. Copy it again from @BotFather.') : reason === 'chat' ? t('The bot cannot write to this chat. Open the bot, press Start, then try again.') : t('Telegram did not answer. Check the internet and try again.') };
    redrawAlerts();
  },
  'alert-off'() { clearAlerts(); ui.alerts = null; alertForm().note = { ok: true, html: t('The alerts are off, and the token was removed from this browser.') }; redrawAlerts(); },
  'ask-reset'() { ask(t('Remove the preview?'), t('This browser goes back to the published content. Orders, the bag and saved products stay.'), t('Remove'), async () => { db.del('content'); await start(false); say('ok', t('The preview was removed from this browser.')); render(); }); },
};
root.addEventListener('click', (event) => {
  const el = event.target.closest('[data-act]');
  if (!el || el.disabled || el.closest('.lk')) return;
  ACTIONS[el.dataset.act]?.(el);
});
function onField(el) {
  if (el.dataset.ui) {
    ui[el.dataset.ui] = el.value;
    if (LIVE && el.dataset.ui === 'orderQ') { clearTimeout(onField.wait); onField.wait = setTimeout(() => loadOrders(), 350); return; }
    if (el.tagName === 'SELECT') { render(); return; }
    const box = document.getElementById({ texts: 'tlist', products: 'plist', orders: 'olist' }[tab]);
    if (box) { const fresh = document.createElement('div'); fresh.innerHTML = VIEWS[tab](); const next = fresh.querySelector(`#${box.id}`); if (next) box.innerHTML = next.innerHTML; }
    return;
  }
  if (el.dataset.text) {
    const key = el.dataset.text, l = el.dataset.lang, value = el.value.trim();
    const o = { ...(draft.text[key] || {}) };
    if (!value || value === TEXT[key][l === 'ar' ? 0 : 1]) delete o[l]; else o[l] = value;
    if (Object.keys(o).length) draft.text[key] = o; else delete draft.text[key];
    markDirty(); return;
  }
  if (el.dataset.order && LIVE) return; // sent when the field is left
  if (el.dataset.order) {
    const list = orders(); const o = list.find((x) => x.no === el.dataset.order);
    if (o) { o[el.dataset.field] = el.dataset.field === 'status' ? (STATUS.some((s) => s[0] === el.value) ? el.value : 'new') : el.value.slice(0, 300); db.set('orders', list); if (el.dataset.field === 'status') render(); }
    return;
  }
  if (el.dataset.alert) { alertForm()[el.dataset.alert] = el.value.trim(); if (el.tagName === 'SELECT') render(); return; }
  const path = el.dataset.path;
  if (!path) return;
  const kind = el.dataset.kind || 'text';
  const refuse = () => { el.classList.add('bad'); markDirty(); }; // the last good value stays in the draft
  el.classList.remove('bad');
  if (kind === 'bool') setPath(path, el.checked ? true : (path.startsWith('settings.') ? false : undefined));
  else if (kind === 'not') setPath(path, el.checked ? undefined : true);
  else if (kind === 'money') { const v = toFils(el.value); if (Number.isNaN(v) || v === 0) refuse(); else setPath(path, v); }
  else if (kind === 'count') { const v = latinDigits(el.value).trim(); if (!/^\d*$/.test(v) || Number(v) > LIMITS.stock) refuse(); else setPath(path, v === '' ? undefined : Number(v)); }
  else if (kind === 'date') setPath(path, dayOk(el.value) ? el.value : '');
  else if (kind === 'track') { const v = el.value.trim(); if (!trackingOk(path.split('.').pop(), v)) refuse(); else setPath(path, v); }
  else if (kind === 'color') { const v = el.value.trim().toLowerCase(); if (!hexOk(v)) refuse(); else { setPath(path, v); paintSample(); const twin = [...root.querySelectorAll(`[data-path="${path}"]`)].find((x) => x !== el); if (twin) { twin.value = v; twin.classList.remove('bad'); } } }
  else if (kind === 'digits') setPath(path, el.value.replace(/[^\d]/g, ''));
  else if (kind === 'url') { const v = el.value.trim(); if (v && !/^https:\/\/[^\s]+$/.test(v)) refuse(); else setPath(path, v); }
  else if (kind === 'post') { const v = el.value.trim(); const code = postCode(v); if (v && !code) refuse(); else setPath(path, code); }
  else setPath(path, el.value);
}
root.addEventListener('input', (event) => { const el = event.target; if (el.matches('input[type=text],input[type=search],input[type=password],input[type=color],textarea')) onField(el); });
root.addEventListener('change', async (event) => {
  const el = event.target;
  if (el.closest('.lk')) return;
  if (LIVE && el.dataset.order) { changeOrder(el.dataset.order, { [el.dataset.field]: el.value.slice(0, 300) }); return; }
  if (el.dataset.upload !== undefined) {
    const file = el.files?.[0]; if (!file) return;
    try {
      const to = el.dataset.upload;
      const data = await shrink(file, to === 'settings.theme.logo');
      if (to === 'arrivals.new') { draft.arrivals.unshift({ img: data, post: '', date: '' }); markDirty(); }
      else if (to.startsWith('hero.')) { const n = Number(to.slice(5)), old = draft.hero[n]; setHero(n, { img: data, id: typeof old === 'string' ? old : old?.id || '' }); }
      else setPath(to, data);
      ui.msg = null;
    } catch (error) { if (error?.message === 'signed-out') return; say('bad', t(error?.message === 'network' ? 'The picture did not reach the site. Check the internet and try again.' : 'This picture could not be used. Try a JPG, PNG or WebP photo.')); }
    render(); return;
  }
  if (el.dataset.import !== undefined) {
    const file = el.files?.[0]; if (!file) return;
    try { const raw = JSON.parse(await file.text()); if (!isSiteFile(raw)) throw new Error('not-a-site-file'); draft = cleanContent(raw); dirty = true; ui.edit = null; ui.newCat = null; say('ok', t(LIVE ? 'The file was opened as a draft. Review it, then publish.' : 'The file was opened as a draft. Review it, then save the preview.')); } catch { say('bad', t('This file is not a site file.')); }
    render(); return;
  }
  if (el.matches('select,input[type=checkbox],input[type=radio],input[type=date]')) { onField(el); if (el.dataset.path && ['products', 'campaign', 'look'].includes(tab)) render(); return; }
  // Leaving a product's price or stock: the badge and the "from" price are drawn again.
  if (el.dataset.path && ui.modal?.kind === 'stock' && !el.classList.contains('bad')) redrawRow(ui.modal.i);
});
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && ui.modal) { ui.modal = null; render(); } });
window.addEventListener('hashchange', () => { window.ShopperAdmin.forget(); const [next, no] = location.hash.slice(1).split('/'); if (LIVE && next === 'orders' && /^RH-\d+$/.test(no || '')) { openOrder(no); return; } tab = VIEWS[next] ? next : 'overview'; ui.edit = null; ui.newCat = null; ui.alerts = null; ui.modal = null; ui.msg = null; render(); window.scrollTo(0, 0); if (LIVE && ['overview', 'orders'].includes(tab)) loadOrders(); });
window.addEventListener('beforeunload', (event) => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
window.addEventListener('storage', (event) => { if (event.key === 'rangehome:orders' && ['overview', 'orders'].includes(tab)) render(); });

// Live: the password first, then the published content and the orders. The list renews every 15 seconds
// while the page is in sight, and at once when an alert arrives.
const HELLO = { lang: () => lang, setLang: (l) => { lang = l; db.set('adminLang', l); document.documentElement.lang = l; document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr'; }, logo: '../assets/brand/admin-192.png', get name() { return lang === 'ar' ? 'لوحة تحكم رينج هوم' : 'Range Home admin'; }, fresh: () => loadOrders({ quiet: true }), open: (no) => openOrder(no) };
async function live() {
  await Panel.start(root, HELLO);
  const r = await Panel.content();
  if (Panel.lost(r)) return;
  if (!r.ok) { root.innerHTML = `<div class="lk lk-gate"><div class="lk-card"><h1>${t('The panel could not open')}</h1><p>${esc(Panel.failure(r))}</p><a class="btn btn-main" href="/admin/">${t('Try again')}</a></div></div>`; return; }
  server.version = r.version; draft = r.content ? cleanContent(r.content) : defaultContent(); baseline = JSON.stringify(draft); dirty = false;
  const [next, no] = location.hash.slice(1).split('/'); tab = VIEWS[next] ? next : 'overview'; render();
  if (next === 'orders' && /^RH-\d+$/.test(no || '')) await openOrder(no); else await loadOrders();
  Panel.refreshDevice(); Panel.alertsOn().then((on) => { server.alertsOn = on; if (tab === 'overview') redrawOrders(); });
  clearInterval(live.timer); live.timer = setInterval(() => { if (!document.hidden) loadOrders({ quiet: true }); }, 15000);
}
// The sign-in ended (12 hours, or a new password elsewhere). Work that was not published stays: signing in again
// opens the panel over the same draft.
if (LIVE) Panel.onLost = async () => {
  if (live.out) return; live.out = true; clearInterval(live.timer);
  await Panel.start(root, { ...HELLO, name: HELLO.name, ended: true }); live.out = false;
  if (!draft) { live(); return; }
  render(); loadOrders(); live.timer = setInterval(() => { if (!document.hidden) loadOrders({ quiet: true }); }, 15000);
};

async function start(first = true) {
  if (LIVE) { await live(); return; }
  const loaded = await loadContent(MODE);
  draft = loaded.content; source = loaded.source; baseline = JSON.stringify(draft); dirty = false;
  if (first) { const next = location.hash.slice(1); tab = VIEWS[next] ? next : 'overview'; render(); }
}
start();
