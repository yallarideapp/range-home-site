// What one stranger must not be able to do to everyone else. Called from server.mjs, which runs the real Worker.
export async function attackTests({ test, assert, call, refused, clear, sql, order, good, password, shopName, passwordPath = '/api/admin/password' }) {
  console.log('\nOne stranger against the shop');

  await test('one visitor who keeps ordering is stopped alone, and the shop stays open for everyone else', async () => {
    await clear();
    for (let i = 0; i < 11; i += 1) await Promise.all(Array.from({ length: 40 }, () => order(good())));   // 440 tries; the shop takes 400 an hour
    refused(await order(good()), 429, 'locked');
    await sql("DELETE FROM attempts WHERE key LIKE 'order-%' AND key NOT LIKE '%:all'");   // the next customer comes from another address
    const next = await order(good()); assert.equal(next.status, 201, `another customer got ${next.text}`);
    await clear();
  });

  await test('the owner’s password cannot be one that everyone tries first', async () => {
    const own = `${shopName.replace(/[^A-Za-z]/g, '')}12345`;   // the shop's own name and a number
    for (const [next, code] of [['1234567890', 'password-letter'], ['00000000000', 'password-letter'], ['password123', 'password-common'], ['Admin12345', 'password-common'], ['aaaaaaaaaa', 'password-common'], [own, 'password-common'], ['short1', 'password-short']]) {
      refused(await call('POST', passwordPath, { body: { current: password, next } }), 400, code);
    }
    assert.equal((await call('GET', '/api/admin/content')).status, 200, 'the old session still works');
    await clear();
  });
}
