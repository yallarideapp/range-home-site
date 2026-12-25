// Checks that need no browser: prices, the content cleaner, texts and the admin's Arabic.
// Run from Source/ with:  npm test
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toFils, jd, money, priced, hasOffer, unitPrice, savingPct, canBuy, priceOrder, deliveryFee, normalMobile, latinDigits, asSold, maxQty, manyPrices, GOVERNORATES, MAX_QTY, MAX_LINES } from '../shared/pricing.js';
import { defaultContent, cleanContent, isSiteFile, LIMITS, imageOk, postCode, postUrl, httpsUrl, shown, brandsOf, publicContent, heroItems } from '../shared/content.js';
import { TEXT, IMPORTANT_TEXT, TEXT_AREAS, textOf, fill } from '../shared/site-text.js';
import { PRIVACY, TERMS, privacyFor, trademarkNotice } from '../shared/legal.js';
import { LIVE_TEXT, goLive } from '../shared/live.js';
import { PRODUCTS, CATEGORIES, ARRIVALS, HERO } from '../shared/catalog.js';
import { showPos } from '../shared/show.js';
import { THEME, themeProblem, themeVars, contrast } from '../shared/theme.js';
import { TRACKING_KEYS, trackingOk, trackingOn } from '../shared/tracking.js';
import { ammanDay, campaignState, dayOk } from '../shared/campaign.js';
import { AR } from '../site/admin/src/ar.js';
import { splashHTML, SPLASH_NAME } from '../site/src/splash.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(here, '..');
let passed = 0;
const failures = [];
function test(name, run) { try { run(); passed += 1; } catch (error) { failures.push(`${name}\n    ${String(error.message).split('\n')[0]}`); } }

// ---- money ----
test('typed prices become whole fils', () => {
  assert.equal(toFils('3.95'), 3950); assert.equal(toFils('1.475'), 1475); assert.equal(toFils('١٫٤٧٥'), 1475); assert.equal(toFils('٣'), 3000);
  assert.equal(toFils(' 12 '), 12000); assert.equal(toFils(''), null);
  for (const bad of ['abc', '-1', '1.2345', '1e3', '1,5,0', '99999999']) assert.ok(Number.isNaN(toFils(bad)), `"${bad}" should be refused`);
});
test('prices print with two decimals, three when the fils need them', () => {
  assert.equal(jd(3950), '3.95'); assert.equal(jd(1475), '1.475'); assert.equal(jd(120000), '120.00'); assert.equal(jd(500), '0.50');
  assert.equal(money(3950, 'ar'), '3.95 د.أ'); assert.equal(money(3950, 'en'), 'JD 3.95');
});
test('offers count only when they are lower than the price', () => {
  assert.ok(hasOffer({ price: 3000, offer: 2000 })); assert.ok(!hasOffer({ price: 3000, offer: 3000 })); assert.ok(!hasOffer({ price: null, offer: 2000 })); assert.ok(!hasOffer({ price: 3000, offer: null }));
  assert.equal(unitPrice({ price: 3000, offer: 2000 }), 2000); assert.equal(unitPrice({ price: 3000, offer: 4000 }), 3000);
  assert.equal(savingPct({ price: 30000, offer: 17950 }), 40);
});
test('only a shown, priced, in-stock product can be bought', () => {
  assert.ok(canBuy({ price: 1000 })); assert.ok(!canBuy({ price: null })); assert.ok(!canBuy({ price: 1000, hidden: true })); assert.ok(!canBuy({ price: 1000, soldOut: true }));
});
test('mobile numbers are Jordanian mobiles in one form', () => {
  for (const ok of ['0771200200', '+962 77 120 0200', '00962771200200', '962771200200', '٠٧٧١٢٠٠٢٠٠', '077-120-0200']) assert.equal(normalMobile(ok), '0771200200', ok);
  for (const bad of ['064000000', '12345', '0761200200', '07712002001', '', 'abc']) assert.equal(normalMobile(bad), '', bad);
  assert.equal(latinDigits('٠١٢٣٤٥٦٧٨٩'), '0123456789');
});

// ---- the order sum ----
const content = defaultContent();
test('an order is priced from the content, never from the bag', () => {
  const mat = content.products.find((p) => p.id === 'door-mat-40x60');
  const order = priceOrder(content, [{ id: mat.id, qty: 3, price: 1 }, { id: 'straw-baskets-lace-3-sizes', qty: 1 }, { id: 'no-such-product', qty: 2 }], 'delivery', 'amman');
  assert.equal(order.lines.length, 1); assert.equal(order.dropped.length, 2);
  assert.equal(order.subtotal, unitPrice(mat) * 3); assert.equal(order.delivery, null); assert.equal(order.total, order.subtotal); assert.equal(order.count, 3);
  assert.equal(order.savings, (mat.price - unitPrice(mat)) * 3);
});
test('quantities and line counts are capped', () => {
  const p = content.products.filter(canBuy);
  const big = priceOrder(content, [{ id: p[0].id, qty: 999 }], 'pickup', '');
  assert.equal(big.lines[0].qty, MAX_QTY);
  const many = priceOrder(content, Array.from({ length: 60 }, (_, i) => ({ id: p[i % p.length].id, qty: 1 })), 'pickup', '');
  assert.ok(many.lines.length <= MAX_LINES);
  for (const qty of [0, -3, 0.5, 'x', null, undefined]) assert.equal(priceOrder(content, [{ id: p[0].id, qty }], 'pickup', '').lines.length, 0, `qty ${qty}`);
});
test('delivery fee follows the settings; empty means the store confirms it', () => {
  const s = { delivery: { amman: null, other: null } };
  assert.equal(deliveryFee(s, 'delivery', 'amman'), null); assert.equal(deliveryFee(s, 'pickup', 'amman'), 0);
  const set = { delivery: { amman: 2000, other: 3000 } };
  assert.equal(deliveryFee(set, 'delivery', 'amman'), 2000); assert.equal(deliveryFee(set, 'delivery', 'irbid'), 3000); assert.equal(deliveryFee(set, 'pickup', 'irbid'), 0);
  const c = cleanContent({ ...content, settings: { ...content.settings, delivery: { amman: 2000, other: 3000 } } });
  const p = c.products.find(canBuy);
  const o = priceOrder(c, [{ id: p.id, qty: 1 }], 'delivery', 'zarqa');
  assert.equal(o.total, unitPrice(p) + 3000);
  assert.equal(GOVERNORATES.length, 12);
});

// ---- the catalogue that ships ----
test('shipped catalogue is whole', () => {
  assert.equal(PRODUCTS.length, 45); assert.equal(CATEGORIES.length, 8); assert.equal(ARRIVALS.length, 12);
  const ids = new Set();
  for (const p of PRODUCTS) {
    assert.ok(!ids.has(p.id), `duplicate id ${p.id}`); ids.add(p.id);
    assert.ok(p.ar && p.en, `${p.id} has both names`);
    assert.ok(CATEGORIES.some((c) => c.id === p.cat), `${p.id} category`);
    assert.ok(p.price === null || (Number.isInteger(p.price) && p.price > 0), `${p.id} price`);
    assert.ok(p.offer === null || (Number.isInteger(p.offer) && p.offer < p.price), `${p.id} offer`);
    assert.ok(postCode(p.post), `${p.id} names its Instagram post`); assert.match(p.date, /^2026-\d\d-\d\d$/);
    assert.ok(existsSync(path.join(source, 'site', p.img)), `${p.id} photo file`);
  }
  for (const a of ARRIVALS) assert.ok(existsSync(path.join(source, 'site', a.img)), `arrival photo ${a.img}`);
  for (const id of HERO) assert.ok(ids.has(id), `hero ${id}`);
  for (const c of CATEGORIES) assert.ok(PRODUCTS.some((p) => p.cat === c.id), `category ${c.id} has products`);
  assert.equal(PRODUCTS.filter((p) => !priced(p)).length, 3);
});
test('nothing the store did not publish is shipped as a fact', () => {
  const s = content.settings;
  assert.equal(s.delivery.amman, null); assert.equal(s.delivery.other, null); assert.equal(s.concept, true);
  assert.equal(s.whatsapp, '962771200200'); assert.equal(s.branches.length, 2);
});

// ---- the content cleaner ----
test('cleaning the shipped content changes nothing, and twice is the same as once', () => {
  const once = cleanContent(defaultContent());
  assert.deepEqual(cleanContent(JSON.parse(JSON.stringify(once))), once);
  assert.equal(once.products.length, 45); assert.equal(once.categories.length, 8); assert.equal(once.hero.length, 6); assert.equal(once.heroRev, 2);
  assert.deepEqual(once.products.map((p) => [p.id, p.price, p.offer]), PRODUCTS.map((p) => [p.id, p.price, p.offer]));
});
test('a broken or hostile site file falls back safely', () => {
  for (const junk of [null, 42, 'x', [], {}, { products: 'no' }, { products: [null, 7, {}], categories: [{}] }]) {
    const c = cleanContent(junk);
    assert.ok(!isSiteFile(junk), JSON.stringify(junk));
    assert.deepEqual(c, defaultContent(), JSON.stringify(junk));
  }
  const bare = cleanContent({ v: 1, products: [], categories: [], settings: {} });
  assert.ok(bare.categories.length === 8 && bare.settings.branches.length === 2 && bare.settings.whatsapp === '962771200200' && bare.settings.phone === '0771200200');
  const c = cleanContent({
    ...defaultContent(),
    products: [{ id: '<img src=x onerror=1>', cat: 'cookware', ar: 'x'.repeat(5000), en: 'ok', price: -5, offer: 'abc', img: 'javascript:alert(1)', post: 'https://evil.example/p/abc/', hidden: 'yes' },
      { id: 'good', cat: 'nope', ar: 'جيد', en: 'Good', price: 2500.7, offer: 9000, img: 'https://evil.example/a.png', post: 'https://www.instagram.com/p/AbC_123-x/' }],
    settings: { ...defaultContent().settings, whatsapp: '<script>', instagram: 'javascript:alert(1)', facebook: 'http://plain.example', delivery: { amman: -1, other: 'x' }, branches: [{ id: 'b', ar: 'فرع', en: 'Branch', map: 'data:text/html,hi' }] },
    text: { 'hero.title': { ar: '<b>عنوان</b>', en: 5 }, 'not.a.key': { ar: 'x' }, __proto__: { ar: 'x' } },
  });
  for (const p of c.products) {
    assert.match(p.id, /^[a-z0-9-]+$/); assert.ok(p.ar.length <= 120);
    assert.ok(p.price === null || (Number.isInteger(p.price) && p.price > 0)); assert.ok(p.offer === null || (Number.isInteger(p.offer) && p.offer < p.price));
    assert.ok(p.img === '' || imageOk(p.img)); assert.ok(c.categories.some((k) => k.id === p.cat));
  }
  assert.match(c.settings.whatsapp, /^\d*$/);
  for (const url of [c.settings.instagram, c.settings.facebook, c.settings.branches[0].map]) assert.ok(url === '' || url.startsWith('https://'), url);
  assert.equal(c.settings.delivery.amman, null); assert.equal(c.settings.delivery.other, null);
  assert.ok(!('not.a.key' in c.text));
  assert.equal(c.products.find((p) => p.id === 'good').post, 'AbC_123-x');
});
test('limits hold', () => {
  const base = defaultContent();
  const c = cleanContent({ ...base, products: Array.from({ length: LIMITS.products + 50 }, (_, i) => ({ ...base.products[0], id: `p-${i}` })), hero: ['a', 'b', 'c', 'd', 'e'] });
  assert.ok(c.products.length <= LIMITS.products); assert.ok(c.hero.length <= LIMITS.hero);
});
test('the top banner: an older saved file gets the six pictures, a later choice is kept', () => {
  const base = defaultContent();
  const first = ['oval-wooden-board-handle', 'teapot-warmer-stainless', 'ceramic-coffee-cups-saucers-4'];
  const older = { ...base, hero: [...first] }; delete older.heroRev;
  assert.deepEqual(cleanContent(older).hero, HERO);
  assert.deepEqual(cleanContent({ ...base, hero: [...first] }).hero, first, 'chosen again after the change: kept');
  const two = { ...base, hero: ['glass-mugs-set-3', 'glass-mugs-set-3', 'small-straw-basket'] }; delete two.heroRev;
  assert.deepEqual(cleanContent(two).hero, ['glass-mugs-set-3', 'small-straw-basket'], 'another choice is left alone, without repeats');
  assert.deepEqual(cleanContent({ ...base, hero: [] }).hero, []);
  assert.equal(HERO.length, LIMITS.hero); assert.equal(new Set(HERO).size, HERO.length);
});
test('the moving row: one picture in the middle, its neighbours beside it, the rest out of sight', () => {
  for (let n = 1; n <= 8; n += 1) for (let at = 0; at < n; at += 1) for (const dir of [1, -1]) {
    const pos = Array.from({ length: n }, (_, i) => showPos(i, at, n, dir));
    assert.equal(pos.filter((p) => p === 0).length, 1, `n=${n}`); assert.equal(pos[at], 0);
    assert.ok(pos.every((p) => Number.isInteger(p) && p >= -2 && p <= 2));
    if (n >= 3) { assert.equal(pos[(at + 1) % n], 1, `next, n=${n}`); assert.equal(pos[(at - 1 + n) % n], -1, `previous, n=${n}`); assert.equal(pos.filter((p) => Math.abs(p) === 1).length, 2); }
    if (n === 2) assert.equal(pos[(at + 1) % n], 1);
  }
  // Moving on: the picture leaving on one side never crosses the row in sight when there are four or more.
  for (let n = 4; n <= 8; n += 1) for (let at = 0; at < n; at += 1) for (const dir of [1, -1]) {
    for (let i = 0; i < n; i += 1) { const from = showPos(i, at, n, dir), to = showPos(i, at + dir, n, dir); if (Math.abs(from) < 2 && Math.abs(to) < 2) assert.ok(Math.abs(from - to) <= 1, `n=${n} from ${from} to ${to}`); if (from === -dir) assert.equal(to, -2 * dir, `leaves on its own side, n=${n}`); }
  }
});
test('links and pictures are checked', () => {
  assert.equal(httpsUrl('https://maps.app.goo.gl/abc'), 'https://maps.app.goo.gl/abc'); assert.equal(httpsUrl('http://x.example'), ''); assert.equal(httpsUrl('javascript:alert(1)'), '');
  assert.ok(imageOk('assets/products/a.webp')); assert.ok(imageOk(`api/photo/${'0a'.repeat(16)}`)); assert.ok(!imageOk('api/photo/../x')); assert.ok(!imageOk('../secret.webp')); assert.ok(!imageOk('https://x.example/a.webp')); assert.ok(!imageOk('data:text/html;base64,AAAA'));
  assert.ok(imageOk('data:image/webp;base64,AAAA')); assert.ok(!imageOk(`data:image/webp;base64,${'A'.repeat(LIMITS.photoBytes * 2)}`));
  assert.equal(postCode('https://www.instagram.com/p/DUn-7NACMIt/'), 'DUn-7NACMIt'); assert.equal(postCode('https://www.instagram.com/reel/DUn-7NACMIt/?x=1'), 'DUn-7NACMIt'); assert.equal(postCode('https://example.com/p/abc/'), '');
  assert.equal(postUrl('DUn-7NACMIt'), 'https://www.instagram.com/p/DUn-7NACMIt/'); assert.equal(postUrl(''), '');
});
test('hidden products are left out of what shoppers see', () => {
  const c = defaultContent(); c.products[0].hidden = true;
  assert.equal(shown(cleanContent(c)).length, 44);
  assert.deepEqual(brandsOf(defaultContent()).sort(), ['Edison', 'Korkmaz', 'Lina', 'الأصيل'].sort());
});

// ---- what the admin can add: options, stock, specifications, banner, campaign, look, measurement ----
// A site file with the first product changed, then cleaned the way the storefront and the admin do it.
const withFirst = (change, settings = {}) => { const raw = defaultContent(); Object.assign(raw.products[0], change); Object.assign(raw.settings, settings); return cleanContent(raw); };
const PIXEL = 'data:image/png;base64,iVBORw0KGgo=';
const SIZES = [{ id: 's', ar: 'صغير', en: 'Small', price: 5000, offer: 4500, stock: 0 }, { id: 'm', ar: 'وسط', en: 'Medium', price: 8000, offer: 6500, stock: 3 }, { id: 'l', ar: 'كبير', en: 'Large', price: 9000, offer: 9500 }];
test('a product with options carries the price of the cheapest one that can be bought', () => {
  const p = withFirst({ options: SIZES, stock: 99 }).products[0];
  assert.deepEqual([p.price, p.offer, p.stock, p.soldOut], [8000, 6500, undefined, undefined]); assert.equal(p.options[2].offer, null); assert.ok(manyPrices(p));
  const out = withFirst({ options: SIZES.map((o) => ({ ...o, stock: 0 })) }).products[0];
  assert.equal(out.soldOut, true); assert.ok(!canBuy(out));
});
test('broken options, stock and specifications are dropped', () => {
  const p = withFirst({ options: [null, { id: 'm' }, { id: '<b>', ar: 'x', price: 1 }, SIZES[1], SIZES[1], { id: 'n', en: 'Only English', price: -5, stock: 2.5 }], specs: [null, { ar: 'المادة' }, { en: 'Material', valueEn: 'Steel' }] }).products[0];
  assert.deepEqual(p.options.map((o) => o.id), ['m', 'n']); assert.deepEqual(p.options[1], { id: 'n', ar: 'Only English', en: 'Only English', price: null, offer: null });
  assert.deepEqual(p.specs, [{ ar: 'Material', en: 'Material', valueAr: 'Steel', valueEn: 'Steel' }]);
  for (const bad of [-1, 1.5, '5', LIMITS.stock + 1]) assert.equal(withFirst({ stock: bad }).products[0].stock, undefined, String(bad));
  assert.equal(withFirst({ options: Array.from({ length: 40 }, (_, i) => ({ id: `o${i}`, ar: 'x', price: 1000 })) }).products[0].options.length, LIMITS.options);
});
test('a file saved before stock was counted keeps what was out of stock', () => {
  const p = withFirst({ soldOut: true }).products[0]; assert.equal(p.stock, 0); assert.equal(p.soldOut, true);
  const back = withFirst({ soldOut: true, stock: 4 }).products[0]; assert.equal(back.stock, 4); assert.equal(back.soldOut, undefined);
});
test('an order takes the chosen option, stops at its stock and adds the fee exactly', () => {
  const c = withFirst({ options: SIZES }, { delivery: { amman: 2500, other: 3750 } }), id = c.products[0].id;
  const order = priceOrder(c, [{ id, opt: 'm', qty: 9, price: 1 }, { id, opt: 'l', qty: 2 }, { id, opt: 's', qty: 1 }, { id, opt: 'gone', qty: 1 }, { id, qty: 1 }], 'delivery', 'irbid');
  assert.deepEqual(order.lines.map((l) => [l.opt, l.qty, l.unit, l.total]), [['m', 3, 6500, 19500], ['l', 2, 9000, 18000]]); assert.equal(order.dropped.length, 3);
  assert.deepEqual([order.subtotal, order.savings, order.delivery, order.total], [37500, 4500, 3750, 41250]); assert.ok(order.lines[0].en.endsWith('(Medium)'));
  assert.equal(priceOrder(c, [{ id, opt: 'm', qty: 1 }], 'delivery', 'amman').total, 9000); assert.equal(priceOrder(c, [{ id, opt: 'm', qty: 1 }], 'pickup', '').total, 6500);
  assert.equal(maxQty(asSold(c.products[0], 'm')), 3); assert.equal(maxQty(asSold(c.products[0], 'l')), MAX_QTY); assert.equal(asSold(c.products[1], 'm'), null);
});
test('the site file says what is out of stock, never how many are left', () => {
  const c = withFirst({ options: SIZES }); c.products[1].stock = 7; c.products[2].stock = 0;
  const out = publicContent(c); assert.ok(!/"stock":[1-9]/.test(JSON.stringify(out))); assert.equal(out.products[2].stock, 0); assert.equal(out.products[0].options[0].stock, 0);
  assert.equal(c.products[1].stock, 7); assert.equal(cleanContent(out).products[2].soldOut, true);
});
test('a banner place holds a product or a picture, and falls back when the product goes', () => {
  const raw = defaultContent(), [a, b, hide] = raw.products; hide.hidden = true;
  raw.hero = [a.id, { img: PIXEL, id: b.id }, { img: PIXEL, id: hide.id }, { img: 'https://example.com/x.png' }, hide.id, 'no-such'];
  const c = cleanContent(raw); assert.deepEqual(c.hero, [a.id, { img: PIXEL, id: b.id }, { img: PIXEL, id: '' }]);
  assert.deepEqual(heroItems(c).map((p) => [p.id, p.img === PIXEL]), [[a.id, false], [b.id, true], ['', true]]);
  raw.hero = [hide.id]; const auto = heroItems(cleanContent(raw)); assert.equal(auto.length, LIMITS.hero); assert.ok(auto.every((p) => p.id && !p.hidden));
});
test('a campaign follows the days of Amman', () => {
  const c = { on: true, ar: 'سحب', en: 'Draw', start: '2026-12-24', end: '2026-12-26' }, at = (iso) => campaignState(c, Date.parse(iso));
  assert.equal(ammanDay(Date.parse('2026-12-23T21:00:00Z')), '2026-12-24');
  assert.deepEqual(at('2026-12-23T20:59:59Z'), { state: 'soon', left: 1 }); assert.deepEqual(at('2026-12-23T21:00:00Z'), { state: 'on', left: 3 });
  assert.deepEqual(at('2026-12-25T21:00:00Z'), { state: 'last', left: 1 }); assert.equal(at('2026-12-26T21:00:00Z'), null);
  assert.equal(campaignState({ ...c, on: false }, 0), null); assert.equal(campaignState({ ...c, end: '2026-12-01' }, 0), null); assert.ok(!dayOk('2026-02-30') && !dayOk('24-12-2026') && dayOk('2028-02-29'));
});
test('colours that make words hard to read are refused', () => {
  assert.equal(themeProblem(THEME), ''); assert.deepEqual(themeVars(THEME), {}); assert.equal(Math.round(contrast('#000000', '#ffffff')), 21);
  assert.equal(themeProblem({ ...THEME, brand: '#ffb3c0' }), 'brand'); assert.equal(themeProblem({ ...THEME, bg: '#8a2a3a' }), 'brandOnBg'); assert.equal(themeProblem({ ...THEME, ink: '#999999' }), 'ink'); assert.equal(themeProblem({ ...THEME, card: 'red' }), 'hex');
  const look = (theme) => withFirst({}, { theme }).settings.theme;
  assert.deepEqual(look({ brand: '#FFB3C0', corners: 'square' }), { ...THEME, corners: 'square' }); assert.equal(look({ brand: '#1F5D4C' }).brand, '#1f5d4c');
  assert.deepEqual(look({ brand: 'red;}body{display:none', corners: 'toString', text: 'huge', logo: 'https://example.com/x.png' }), THEME); assert.equal(themeVars(look({ text: 'large' }))['--fs'], '1.08');
});
test('only real Google IDs are kept, and nothing is measured without one', () => {
  assert.ok(trackingOk('gaId', 'G-ABC1234567') && trackingOk('adsId', 'AW-123456789') && trackingOk('gaId', '')); for (const bad of ['UA-1-1', 'g-abc123', 'G-<script>', 'AW-1']) assert.ok(!trackingOk('gaId', bad), bad);
  const s = withFirst({}, { tracking: { gaId: 'G-ABC1234567', adsId: 'AW-x', adsOrderLabel: "a'b", extra: 1 } }).settings; assert.deepEqual(s.tracking, { gaId: 'G-ABC1234567', adsId: '', adsOrderLabel: '', adsContactLabel: '' }); assert.ok(trackingOn(s));
  assert.ok(!trackingOn(content.settings)); assert.deepEqual(Object.keys(content.settings.tracking), TRACKING_KEYS);
});
test('the privacy policy says so when measurement is on', () => {
  assert.equal(privacyFor(false), PRIVACY); const on = privacyFor(true); assert.equal(on.sections.length, PRIVACY.sections.length);
  assert.equal(on.sections.filter((sec, i) => sec !== PRIVACY.sections[i]).length, 2); const all = JSON.stringify(on.sections); assert.ok(/Google Analytics/.test(all) && /[\u0600-\u06ff]/.test(all)); assert.ok(!/Google Analytics/.test(JSON.stringify(PRIVACY)));
});
test('keys for order alerts never enter the content', () => {
  const raw = defaultContent(); raw.settings.alerts = { token: '123:secret' }; raw.alerts = { token: '123:secret' }; assert.ok(!JSON.stringify(cleanContent(raw)).includes('secret'));
});
test('the admin button shows until the owner hides it', () => {
  const raw = defaultContent(); delete raw.settings.adminLink; assert.equal(cleanContent(raw).settings.adminLink, true); raw.settings.adminLink = false; assert.equal(cleanContent(raw).settings.adminLink, false);
});
test('a branch keeps its own phone and hours', () => {
  const raw = defaultContent(); Object.assign(raw.settings.branches[0], { phone: '079-123 4567', hoursAr: ' يوميًا ', map: 'javascript:alert(1)' }); const b = cleanContent(raw).settings.branches[0]; assert.deepEqual([b.phone, b.hoursAr, b.hoursEn, b.map], ['0791234567', 'يوميًا', '', '']);
});

// ---- texts ----
test('every text has Arabic and English with the same placeholders', () => {
  const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const [key, pair] of Object.entries(TEXT)) {
    assert.ok(Array.isArray(pair) && pair.length === 2 && pair[0].trim() && pair[1].trim(), key);
    assert.equal(holes(pair[0]), holes(pair[1]), key);
    assert.ok(TEXT_AREAS.some(([id]) => id === key.split('.')[0]), `${key} belongs to an area the admin lists`);
  }
  for (const key of IMPORTANT_TEXT) assert.ok(TEXT[key], key);
  assert.equal(textOf({ text: { 'hero.title': { ar: 'عنوان' } } }, 'hero.title', 'ar'), 'عنوان');
  assert.equal(textOf({ text: {} }, 'hero.title', 'en'), TEXT['hero.title'][1]);
  assert.equal(fill('a {n} b {x}', { n: 3 }), 'a 3 b {x}');
});
test('every text key the storefront uses exists', () => {
  const app = readFileSync(path.join(source, 'site/src/app.js'), 'utf8');
  const used = new Set([...app.matchAll(/\b(?:t|raw)\(\s*'([a-z][\w.]*)'/g)].map((m) => m[1]));
  assert.ok(used.size > 100, `${used.size} keys found`);
  for (const key of used) assert.ok(TEXT[key], `missing text: ${key}`);
});
test('legal pages are complete in both languages and name no payment by card', () => {
  for (const doc of [PRIVACY, TERMS]) {
    assert.ok(doc.title[0] && doc.title[1] && doc.sections.length >= 5);
    for (const [arHead, enHead, ar, en] of doc.sections) { assert.ok(arHead && enHead && ar.length && en.length, enHead); assert.equal(ar.length, en.length, enHead); }
  }
  const notice = trademarkNotice('en', ['Lina', 'Korkmaz']);
  assert.ok(notice.includes('Lina') && notice.includes('Korkmaz'));
  assert.ok(trademarkNotice('ar', []).length > 10);
});

// ---- the admin's Arabic ----
test('every admin sentence has Arabic with the same placeholders', () => {
  const src = readFileSync(path.join(source, 'site/admin/src/admin.js'), 'utf8');
  const keys = new Set();
  for (const m of src.matchAll(/\bt\(\s*'((?:\\'|[^'])+)'/g)) keys.add(m[1].replace(/\\'/g, "'"));
  // t(condition ? 'One sentence' : 'Another'): the sentences after "?" and ":".
  for (const call of src.matchAll(/\bt\((?=[A-Za-z!])/g)) {
    let at = call.index + call[0].length; const from = at;
    for (let open = 1; open && at < src.length; at += 1) { if (src[at] === '(') open += 1; if (src[at] === ')') open -= 1; }
    for (const m of src.slice(from, at).matchAll(/[?:]\s*'([^']+)'/g)) if (/[A-Z]/.test(m[1][0])) keys.add(m[1]);
  }
  for (const m of src.split('\n').find((line) => line.startsWith('const FIND =')).matchAll(/'(Search[^']+)'/g)) keys.add(m[1]);
  for (const name of ['STATUS', 'TABS']) for (const m of src.split('\n').find((line) => line.startsWith(`const ${name} =`)).matchAll(/\['[a-z]+', '([^']+)'/g)) keys.add(m[1]);
  for (const [, label] of TEXT_AREAS) keys.add(label);
  assert.ok(keys.size > 200, `${keys.size} sentences found`);
  const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const key of keys) { assert.ok(AR[key], `no Arabic for: ${key}`); assert.equal(holes(key), holes(AR[key]), key); }
  for (const key of Object.keys(AR)) assert.ok(keys.has(key), `Arabic for a sentence the admin no longer uses: ${key}`);
});

// ---- the opening screen ----
test('the opening screen is in the page, silent for screen readers and shown every time the site is opened', () => {
  const html = splashHTML();
  assert.match(html, /^<div class="splash" id="splash" aria-hidden="true">/);
  assert.ok(!/style=|<script/i.test(html), 'no inline style or script (the site sends a strict security policy)');
  for (const part of ['class="wordmark splash-name"', 'class="splash-mark"', 'class="door door-']) assert.equal(html.split(part).length, 3, `both doors carry ${part}`);
  assert.ok(SPLASH_NAME.ar && SPLASH_NAME.en);
  const page = readFileSync(path.join(source, 'site/index.html'), 'utf8');
  assert.ok(page.includes('<!-- __SPLASH__ -->') && /<script src="boot\.js\?v=__BUILD__"><\/script>/.test(page));
  const boot = readFileSync(path.join(source, 'site/boot.js'), 'utf8');
  const app = readFileSync(path.join(source, 'site/src/app.js'), 'utf8');
  assert.ok(boot.includes("'back_forward'") && !/sessionStorage/.test(boot), 'only the back button skips the doors');
  assert.ok(app.includes("classList.contains('splash-seen')") && !app.includes('rangehome:splash'), 'app.js keeps no "already seen" mark');
});

// ---- the live copy (its own server) ----
test('the live wording replaces what is said about WhatsApp, and only that', () => {
  const before = { how: PRIVACY.sections.find((s) => s[1] === 'How the order reaches the store'), n: PRIVACY.sections.length, next: TEXT['order.next'] };
  goLive();
  for (const key of Object.keys(LIVE_TEXT)) assert.ok(TEXT[key][0] && TEXT[key][1], key);
  assert.notEqual(TEXT['order.next'], before.next);
  assert.equal(PRIVACY.sections.length, before.n);
  const all = JSON.stringify([PRIVACY, privacyFor(true)]);
  assert.ok(all.includes('Cloudflare') && all.includes('Resend') && !all.includes('It reaches the store only when you tap'));
  assert.ok(!all.includes('orders you prepared on this device') && !all.includes('طلباتك التي جهّزتها'));
});

console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) { console.log(failures.map((f) => `FAIL  ${f}`).join('\n')); process.exit(1); }
