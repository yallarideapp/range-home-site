// Shopper accounts, tried the way a shopper, a stranger and the owner would. Called from server.mjs, which runs the
// real Worker and the stand-in for Resend.
export async function shopperTests({ test, assert, call, refused, clear, sql, wait, got, order, good, prefix, shop, reset, HIDE, password = 'shop password 1' }) {
  const ask = (method, name, body, jar = '', more = {}) => call(method, `/api/customer/${name}`, { body, jar, ...more });
  const person = (change = {}) => ({ name: 'ليلى <b>تجربة</b>', email: 'layla@example.com', mobile: '٠٧٩ ٠٠٠ ٠٠٠٠', password: 'zaytoon44', consent: true, ...change });
  const jarOf = (r) => r.set.split(';')[0];
  const mail = async (change = {}) => { const now = (await call('GET', '/api/admin/mail')).data.mail; const r = await call('POST', '/api/admin/mail', { body: { key: 're_full_TESTKEYTESTKEYTESTKEY', sender: 'orders@shop.example', owner: 'owner@example.com', orders: true, resets: true, password, revision: now.revision, ...change } }); assert.equal(r.status, 200, r.text); return r.data.mail; };
  let layla = ''; let omar = '';
  console.log('\nShopper accounts');

  await test('an account needs a real email, a good password and consent, and the password is never kept', async () => {
    await clear();
    for (const [change, code] of [[{ email: 'layla@' }, 'bad-email'], [{ name: 'x' }, 'name'], [{ mobile: '12' }, 'mobile'], [{ consent: false }, 'consent'], [{ password: 'short1a' }, 'password-short'], [{ password: '12345678' }, 'password-letter'], [{ password: 'Password1' }, 'password-common'], [{ password: 'a'.repeat(201) }, 'password-long'], [{ password: 12345678 }, 'password-short']]) refused(await ask('POST', 'register', person(change)), 400, code);
    refused(await ask('POST', 'register', person(), '', { origin: 'https://evil.example' }), 403, 'origin'); refused(await ask('POST', 'register', person(), '', { type: 'text/plain' }), 415, 'type'); refused(await ask('POST', 'register', person({ name: 'x'.repeat(5000) })), 413, 'too-big');
    const made = await ask('POST', 'register', person()); assert.equal(made.status, 201, made.text); assert.deepEqual(made.data.customer, { email: 'layla@example.com', name: 'ليلى <b>تجربة</b>', mobile: '0790000000' });
    for (const part of ['_customer=', 'Path=/api;', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Max-Age=604800']) assert.ok(made.set.includes(part), `${part} in ${made.set}`);
    layla = jarOf(made); refused(await ask('POST', 'register', person({ email: ' LAYLA@Example.com ' })), 409, 'email-in-use');
    const kept = JSON.stringify([await sql('SELECT * FROM customers'), await sql('SELECT * FROM customer_sessions'), await sql('SELECT * FROM attempts')]); for (const word of ['zaytoon44', layla.split('=')[1], '127.0.0.1']) assert.ok(!kept.includes(word), word);
    const two = await Promise.all([1, 2, 3].map(() => ask('POST', 'register', person({ email: 'omar@example.com', name: 'عمر', mobile: '' })))); assert.deepEqual(two.map((r) => r.status).sort(), [201, 409, 409]); omar = jarOf(two.find((r) => r.status === 201)); await clear();
  });
  await test('signing in tells a stranger nothing, and the two kinds of sign-in never open each other', async () => {
    const wrong = await ask('POST', 'login', { email: 'layla@example.com', password: 'not this one' }); const nobody = await ask('POST', 'login', { email: 'nobody@example.com', password: 'not this one' }); refused(wrong, 403, 'bad-credentials'); assert.equal(wrong.text, nobody.text); assert.equal(wrong.status, nobody.status);
    const back = await ask('POST', 'login', { email: 'Layla@example.com', password: 'zaytoon44' }); assert.equal(back.status, 200, back.text); layla = jarOf(back);
    assert.equal((await ask('GET', 'session', undefined, layla)).data.customer.email, 'layla@example.com'); assert.equal((await ask('GET', 'session')).data.customer, null);
    refused(await call('GET', '/api/admin/orders', { jar: layla }), 401, 'signed-out'); refused(await call('GET', '/api/admin/orders', { jar: layla.replace(/^[^=]+/, layla.split('=')[0].replace('_customer', '_admin')) }), 401, 'signed-out');
    refused(await call('GET', '/api/customer/orders'), 401, 'signed-out'); // the owner's own cookie
    for (const jar of ['', `${layla.split('=')[0]}=${'a'.repeat(64)}`, `${layla}0`]) for (const [m, u, b] of [['GET', 'orders'], ['PATCH', 'profile', { name: 'عمر علي' }], ['POST', 'password', { current: 'zaytoon44', password: 'another-55' }]]) refused(await ask(m, u, b, jar), 401, 'signed-out');
    refused(await ask('GET', 'nothing', undefined, layla), 404, 'not-found');
  });
  await test('name and mobile can change, the email cannot', async () => {
    const r = await ask('PATCH', 'profile', { name: '  ليلى   أحمد ', mobile: '+962 79 000 0000', email: 'other@example.com', id: 'x' }, layla); assert.equal(r.status, 200, r.text); assert.deepEqual(r.data.customer, { email: 'layla@example.com', name: 'ليلى أحمد', mobile: '0790000000' });
    refused(await ask('PATCH', 'profile', { name: 'ليلى أحمد', mobile: 'abc' }, layla), 400, 'mobile'); refused(await ask('PATCH', 'profile', { name: 'ليلى' }, layla, { origin: 'https://evil.example' }), 403, 'origin');
  });
  let mine = '';
  await test('an order placed while signed in is hers alone; a guest’s order, or a made-up owner, belongs to nobody', async () => {
    await clear(); const id = (await sql("SELECT id FROM customers WHERE email = 'layla@example.com'"))[0].id;
    const placed = await order(good(), { jar: layla }); assert.equal(placed.status, 201, placed.text); mine = placed.data.no;
    const fake = await order(good({ customer_id: id, customerId: id, customer: id, owner: id })); assert.equal(fake.status, 201);
    const seen = (await ask('GET', 'orders', undefined, layla)); assert.deepEqual(seen.data.orders.map((o) => o.no), [mine]); const [o] = seen.data.orders;
    assert.equal(o.sum.length, 2); assert.equal(o.lines.length, 2); assert.ok(o.lines[0].length && o.lines[1].length && o.sum.every(Boolean), seen.text); assert.ok(!/undefined|NaN|\[object|null/.test(JSON.stringify([o.sum, o.lines])), seen.text);
    for (const word of HIDE) assert.ok(!seen.text.includes(word), `${word} in the history`);
    assert.deepEqual((await ask('GET', 'orders', undefined, omar)).data.orders, []); for (const bad of ['x', '-1', "1' OR 1=1"]) refused(await ask('GET', `orders?before=${encodeURIComponent(bad)}`, undefined, layla), 400, 'cursor');
    assert.deepEqual((await ask('GET', 'orders?before=1', undefined, layla)).data.orders, []);
  });
  await test('a new password needs the current one and ends the other sessions', async () => {
    const other = jarOf(await ask('POST', 'login', { email: 'layla@example.com', password: 'zaytoon44' })); refused(await ask('POST', 'password', { current: 'wrong-one', password: 'another-55' }, layla), 403, 'wrong-password'); refused(await ask('POST', 'password', { current: 'zaytoon44', password: '55555555' }, layla), 400, 'password-letter');
    const r = await ask('POST', 'password', { current: 'zaytoon44', password: 'another-55' }, layla); assert.equal(r.status, 200, r.text); const old = layla; layla = jarOf(r);
    for (const jar of [old, other]) refused(await ask('GET', 'orders', undefined, jar), 401, 'signed-out'); assert.equal((await ask('GET', 'orders', undefined, layla)).status, 200); refused(await ask('POST', 'login', { email: 'layla@example.com', password: 'zaytoon44' }), 403, 'bad-credentials');
    assert.equal((await ask('POST', 'logout', {}, omar)).status, 200); refused(await ask('GET', 'orders', undefined, omar), 401, 'signed-out');
  });
  await test('forgotten password: off until the owner turns it on with the shop’s own sender', async () => {
    await clear(); const off = await mail({ resets: false }); assert.equal(off.resets, false); assert.equal((await ask('GET', 'session')).data.resetAvailable, false); refused(await ask('POST', 'forgot', { email: 'layla@example.com' }), 503, 'not-configured');
    const trial = await mail({ sender: 'onboarding@resend.dev' }); assert.equal(trial.resets, false); refused(await ask('POST', 'forgot', { email: 'layla@example.com' }), 503, 'not-configured');
    assert.equal((await mail()).resets, true); assert.equal((await ask('GET', 'session')).data.resetAvailable, true);
  });
  await test('the link goes only to the account’s own address, works once, and signs in', async () => {
    await clear(); got.mail.length = 0; const known = await ask('POST', 'forgot', { email: 'Layla@example.com', lang: 'en' }); const unknown = await ask('POST', 'forgot', { email: 'nobody@example.com', lang: 'en' }); assert.equal(known.status, 200); assert.equal(known.text, unknown.text); await wait(700);
    assert.equal(got.mail.length, 1); const [m] = got.mail; assert.deepEqual(m.to, ['layla@example.com']); assert.ok(m.subject.includes(shop[0])); assert.ok(!JSON.stringify(m).includes('ليلى'), 'no typed text in the email'); assert.ok(m.text.includes(reset), `${reset} in ${m.text}`);
    const token = m.text.match(/[a-f0-9]{64}/)[0]; const stored = JSON.stringify(await sql('SELECT * FROM password_resets')); assert.ok(!stored.includes(token));
    refused(await ask('POST', 'reset', { token: 'b'.repeat(64), password: 'third-pass-66' }), 400, 'reset-expired'); refused(await ask('POST', 'reset', { token, password: '1234567' }), 400, 'password-short');
    const r = await ask('POST', 'reset', { token, password: 'third-pass-66' }); assert.equal(r.status, 200, r.text); refused(await ask('POST', 'reset', { token, password: 'fourth-pass-77' }), 400, 'reset-expired'); refused(await ask('GET', 'orders', undefined, layla), 401, 'signed-out'); layla = jarOf(r); assert.deepEqual((await ask('GET', 'orders', undefined, layla)).data.orders.map((o) => o.no), [mine]);
    await ask('POST', 'forgot', { email: 'layla@example.com' }); await wait(500); const late = got.mail.at(-1).text.match(/[a-f0-9]{64}/)[0]; assert.ok(got.mail.at(-1).subject.includes(shop[1])); await sql('UPDATE password_resets SET expires = 1'); refused(await ask('POST', 'reset', { token: late, password: 'fifth-pass-88' }), 400, 'reset-expired');
  });
  await test('guessing is stopped: ten tries, also when they come at once', async () => {
    await clear(); const all = await Promise.all(Array.from({ length: 20 }, (_, i) => ask('POST', 'login', { email: 'layla@example.com', password: `guess-${i}-guess` }))); assert.equal(all.filter((r) => r.status === 403).length, 10); assert.equal(all.filter((r) => r.data.error === 'locked').length, 10);
    refused(await ask('POST', 'login', { email: 'layla@example.com', password: 'third-pass-66' }), 429, 'locked'); await clear();
  });
  await test('the owner sees who has an account, finds them, and can remove one; the order stays', async () => {
    const list = async (q = '') => (await call('GET', `/api/admin/customers?q=${encodeURIComponent(q)}`)).data; const all = await list(); assert.deepEqual(all.customers.map((c) => c.email), ['omar@example.com', 'layla@example.com']); assert.equal(all.next, null);
    const her = all.customers[1]; assert.equal(her.orders, 1); assert.equal(her.mobile, '0790000000'); assert.ok(her.at); assert.ok(!/hash|salt|generation|token/.test(JSON.stringify(all)));
    for (const q of ['ليلى', 'LAYLA@', '٠٧٩٠', '+962 79 000']) assert.deepEqual((await list(q)).customers.map((c) => c.email), ['layla@example.com'], q); for (const q of ['%', '_', "' OR 1=1 --"]) assert.equal((await list(q)).customers.length, 0, q);
    refused(await call('DELETE', '/api/admin/customer', { body: { id: her.id }, origin: 'https://evil.example' }), 403, 'origin'); refused(await call('DELETE', '/api/admin/customer', { body: { id: 'x' } }), 400, 'bad');
    assert.equal((await call('DELETE', '/api/admin/customer', { body: { id: her.id } })).status, 200); refused(await call('DELETE', '/api/admin/customer', { body: { id: her.id } }), 404, 'not-found'); refused(await ask('GET', 'orders', undefined, layla), 401, 'signed-out');
    assert.equal((await list()).customers.length, 1); assert.ok((await call('GET', `/api/admin/orders?q=${mine}`)).data.orders.some((o) => o.no === mine)); assert.equal((await sql('SELECT count(*) AS n FROM customer_sessions'))[0].n + (await sql('SELECT count(*) AS n FROM password_resets'))[0].n, 0);
  });
  await test('what a customer types reaches the owner’s email as plain text', async () => {
    got.mail.length = 0; const r = await order(good({ name: 'زبون <img src=x>' })); assert.equal(r.status, 201, r.text); await wait(700); const m = got.mail.find((x) => x.subject.includes(r.data.no)); assert.ok(m, 'the email came'); assert.ok(m.html.includes('&lt;img src=x&gt;') && !m.html.includes('<img')); await clear();
  });
}
