// Range Home's part of tests/server.mjs.
import { cleanContent, defaultContent } from '../shared/content.js';
import { priceOrder, canBuy, hasOptions } from '../shared/pricing.js';

const shipped = cleanContent(defaultContent());
const [first, second, third, fourth] = shipped.products.filter((p) => canBuy(p) && !hasOptions(p));
const sum = (content, lines, fulfil = 'delivery', gov = 'zarqa') => priceOrder(content, lines, fulfil, gov).total;
export const shop = {
  en: 'Range Home', ar: 'رينج هوم', prefix: 'RH', statuses: ['new', 'confirmed'], adminPath: '/admin/', contentPath: '/content.json', icon: 'brand/admin-192.png',
  shipped, read: (text) => JSON.parse(text), junk: { v: 1 }, customer: ['زبون تجربة', '0790000000', 'شارع 36'],
  order(content) { const lines = [{ id: first.id, qty: 2 }, { id: second.id, qty: 1 }]; return { name: 'زبون تجربة', mobile: '+962 79 000 0000', fulfil: 'delivery', branch: '', gov: 'zarqa', address: 'شارع 36، بناية 4', notes: '', lines, total: sum(content, lines) }; },
  change(c) { c.products.find((p) => p.id === second.id).price += 1000; c.products.find((p) => p.id === third.id).hidden = true; c.products.find((p) => p.id === fourth.id).stock = 3; },
  changed(seen, text, assert) { assert.equal(seen.products.find((p) => p.id === second.id).price, second.price + 1000); assert.ok(!seen.products.some((p) => p.id === third.id)); assert.ok(!('stock' in seen.products.find((p) => p.id === fourth.id))); },
  photo(c, src) { c.products[0].img = src; },
  saved(o, assert) { assert.equal(o.lines.length, 2); assert.equal(o.lines.reduce((n, l) => n + l.total, 0), o.total); assert.equal(o.gov, 'zarqa'); },
  tricks: (c) => [
    [{ total: 1 }, 409, 'price-changed'], [{ lines: [{ id: third.id, qty: 1 }], total: 0 }, 409, 'not-available'], [{ lines: [{ id: 'no-such-thing', qty: 1 }], total: 0 }, 409, 'not-available'], [{ lines: [{ id: fourth.id, qty: 4 }], total: 1 }, 409, 'few-left'],
    ...[0, -1, 1.5, 21, '2', null].map((qty) => [{ lines: [{ id: first.id, qty }] }, 400, 'lines']), [{ lines: [] }, 400, 'lines'], [{ lines: [{ id: first.id, qty: 1 }, { id: first.id, qty: 1 }] }, 400, 'lines'], [{ lines: Array.from({ length: 31 }, (_, i) => ({ id: `x-${i}`, qty: 1 })) }, 400, 'lines'],
    [{ name: 'x' }, 400, 'name'], [{ mobile: '064000000' }, 400, 'mobile'], [{ gov: 'paris' }, 400, 'gov'], [{ address: '' }, 400, 'address'], [{ fulfil: 'pickup', branch: 'nowhere' }, 400, 'branch'], [{ fulfil: 'drone' }, 400, 'bad'],
  ],
  more: [{ name: 'pickup is free of delivery, a set fee is added, and the switch closes ordering', async run({ assert, order, good, publish, refused, live }) {
    const lines = [{ id: first.id, qty: 1 }]; const branch = live().settings.branches[0].id;
    assert.equal((await order(good({ lines, fulfil: 'pickup', branch, total: sum(live(), lines, 'pickup') }))).status, 201);
    const before = sum(live(), lines); await publish((c) => { c.settings.delivery = { amman: 2000, other: 3000 }; });
    refused(await order(good({ lines, total: before })), 409, 'price-changed'); assert.equal((await order(good({ lines, total: before + 3000 }))).status, 201);
    await publish((c) => { c.settings.ordersOn = false; }); refused(await order(good({ lines, total: before + 3000 })), 403, 'orders-off'); await publish((c) => { c.settings.ordersOn = true; });
  } }],
};
