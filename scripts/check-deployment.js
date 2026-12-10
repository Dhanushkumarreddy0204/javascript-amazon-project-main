import assert from 'node:assert/strict';

const base = new URL(process.env.STOREFRONT_URL || process.argv[2]);
assert.match(base.protocol, /^https?:$/, 'Enter an HTTP or HTTPS storefront URL');

async function request(path, status = 200) {
  const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(15_000) });
  assert.equal(response.status, status, path);
  assert.equal(new URL(response.url).origin, base.origin, path + ' redirected to another origin');
  return response;
}

for (const path of ['/', '/checkout.html', '/admin.html?tab=inventory']) {
  const page = await request(path);
  assert.match(page.headers.get('content-type') || '', /text\/html/, path);
  assert.match(await page.text(), /id="root"/, path);
}
const products = await (await request('/api/products')).json();
assert.ok(Array.isArray(products) && products.some(product => product.variants?.length), 'The catalog includes inventory');
assert.deepEqual(await (await request('/api/me')).json(), { user: null });
assert.ok((await (await request('/api/admin/inventory/export', 401)).json()).error);
assert.ok((await (await request('/api/admin/orders', 401)).json()).error);
console.log(`Deployment verified at ${base.origin} with ${products.length} products.`);
