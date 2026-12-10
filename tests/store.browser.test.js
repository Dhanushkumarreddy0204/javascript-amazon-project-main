import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { openStore } from '../backend/db.js';
import { createApp } from '../backend/server.js';

test('built storefront supports checkout, fulfillment and inventory CSV', { timeout: 60_000 }, async t => {
  const store = await openStore({ url: '', file: ':memory:' });
  const server = createApp(store).listen(0, '127.0.0.1');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await store.close();
  });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const buyer = await browser.newPage();
  const admin = await browser.newPage();
  const errors = [];
  for (const page of [buyer, admin]) {
    page.setDefaultTimeout(10_000);
    page.on('pageerror', error => errors.push(error.message));
  }
  const button = (page, name) => page.getByRole('button', { name, exact: true });
  const text = (page, value) => page.getByText(value, { exact: true });
  const heading = (page, name) => page.getByRole('heading', { name });
  const go = async (page, path) => assert.equal((await page.goto(base + path)).status(), 200);
  async function signUp(page, name, email) {
    const form = page.locator('#signup');
    await form.getByLabel('Name').fill(name);
    await form.getByLabel('Email').fill(email);
    await form.getByLabel('Password').fill('browser-test-password');
    await button(form, 'Create account').click();
  }

  await go(buyer, '/amazon.html');
  const product = buyer.locator('.card h2 a').filter({ hasText: 'Athletic Cotton Socks' });
  const productPath = await product.getAttribute('href');
  await product.click();
  const sku = await buyer.getByLabel('Option').inputValue();
  await button(buyer, 'Add to cart').click();
  await buyer.getByRole('link', { name: 'Cart 1' }).click();
  await buyer.getByRole('link', { name: 'Sign in to check out' }).click();
  await signUp(buyer, 'Browser Buyer', 'buyer@example.test');
  await heading(buyer, 'Order summary').waitFor();
  await buyer.getByLabel('Recipient and full address').fill('Browser Buyer, 7 Test Road');
  await button(buyer, 'Save address').click();
  await button(buyer, 'Place your order').click();
  await buyer.getByRole('link', { name: 'Track package' }).click();
  await text(buyer.locator('.timeline'), 'Confirmed').waitFor();

  await go(admin, '/account.html');
  await signUp(admin, 'Browser Admin', 'admin@example.test');
  await heading(admin, 'Shop the catalog').waitFor();
  await store.transaction(query => query("UPDATE users SET role='admin' WHERE email=$1", ['admin@example.test']));
  await go(admin, '/admin.html?tab=orders');
  for (const action of ['Mark packed', 'Mark shipped', 'Mark delivered']) {
    await button(admin, action).click();
  }
  await text(admin, 'Delivered').waitFor();
  await buyer.reload();
  for (const status of ['Confirmed', 'Packed', 'Shipped', 'Delivered']) {
    await text(buyer.locator('.timeline'), status).waitFor();
  }

  await go(admin, '/admin.html?tab=inventory');
  await text(admin, 'Import or export CSV').click();
  const [download] = await Promise.all([
    admin.waitForEvent('download'),
    button(admin, 'Export inventory CSV').click()
  ]);
  assert.equal(download.suggestedFilename(), 'inventory.csv');
  const [header, ...rows] = (await readFile(await download.path(), 'utf8')).trim().split(/\r?\n/);
  assert.equal(header, 'sku,previous_stock,stock');
  const row = rows.find(line => line.startsWith(sku + ','));
  assert.ok(row);
  const [, stock] = row.split(',');
  assert.equal(stock, '11');
  await admin.getByLabel('Inventory CSV').setInputFiles({
    name: 'inventory.csv', mimeType: 'text/csv',
    buffer: Buffer.from(`${header}\n${sku},${stock},6\n`)
  });
  await button(admin, 'Import inventory CSV').click();
  await admin.locator('#notice').filter({ hasText: 'Updated 1 variant.' }).waitFor();
  await go(buyer, productPath);
  await buyer.getByLabel('Option').selectOption(sku);
  await text(buyer, '6 available').waitFor();
  assert.deepEqual(errors, []);
});
