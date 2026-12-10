import { issue } from './catalog.js';

const header = 'sku,previous_stock,stock';
const rowPattern = /^("?)([a-zA-Z0-9_-]{1,150})\1,("?)(\d{1,10})\3,("?)(\d{1,10})\5$/;

export function registerInventoryCsvRoutes(route) {
  route('get', '/admin/inventory/export', 'admin', async ({ q }) => {
    const variants = await q('SELECT sku,stock FROM variants ORDER BY sku');
    return { csv: [header, ...variants.map(({ sku, stock }) => [sku, stock, stock].join(','))].join('\r\n') + '\r\n' };
  });

  route('post', '/admin/inventory/import', 'admin', async ({ q, body }) => {
    const { csv } = body;
    if (typeof csv !== 'string' || Buffer.byteLength(csv) > 32 * 1024) issue('Choose an inventory CSV under 32 KB.');
    const [columns, ...lines] = csv.replace(/^\uFEFF/, '').trimEnd().split(/\r\n|\n|\r/);
    if (columns?.replaceAll('"', '') !== header || !lines.length || lines.length > 500) {
      issue('Use the exported CSV header and include 1 to 500 rows.');
    }

    const seen = new Set();
    const updates = lines.map((line, index) => {
      const match = rowPattern.exec(line);
      if (!match) issue(`Row ${index + 2}: enter a SKU and whole stock quantities.`);
      const [, , sku, , original, , desired] = match;
      const previousStock = Number(original);
      const stock = Number(desired);
      if (seen.has(sku)) issue(`Row ${index + 2}: duplicate SKU ${sku}.`);
      if (previousStock > 2147483647 || (stock !== previousStock && stock > 1000000)) {
        issue(`Row ${index + 2}: new stock must be between 0 and 1,000,000.`);
      }
      seen.add(sku);
      return { sku, previousStock, stock };
    });

    const known = new Set((await q('SELECT sku FROM variants')).map(({ sku }) => sku));
    const unknown = updates.find(({ sku }) => !known.has(sku));
    if (unknown) issue(`Unknown SKU ${unknown.sku}.`);

    updates.sort((a, b) => a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0);
    let updated = 0;
    for (const { sku, previousStock, stock } of updates) {
      if (stock === previousStock) continue;
      const changed = await q('UPDATE variants SET stock=$1 WHERE sku=$2 AND stock=$3 RETURNING sku', [stock, sku, previousStock]);
      if (!changed.length) issue(`Stock changed for ${sku}. Export a fresh CSV and try again.`, 409);
      updated++;
    }
    return { updated };
  });
}
