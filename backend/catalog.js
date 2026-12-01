import { deliveryOptions } from '../data/deliveryOptions.js';

export function issue(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}
export function string(value, max, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) issue('Enter a valid ' + label + '.');
  return value.trim();
}
export function integer(value, min, max, label) {
  if (!Number.isSafeInteger(value) || value < min || value > max) issue('Enter a valid ' + label + '.');
  return value;
}

function photo(metadata,sku) {
  const finish = Number(sku.match(/-f(\d+)(?:-\d+)?$/)?.[1] || 0);
  return metadata.finishes?.[finish]?.image || metadata.image;
}

export async function catalog(q) {
  const rows = await q('SELECT * FROM products ORDER BY name');
  const variants = await q('SELECT * FROM variants ORDER BY sku');
  const ratings = await q('SELECT product,COUNT(*) AS n,SUM(stars) AS stars FROM reviews GROUP BY product');
  return rows.map(row => {
    const p = JSON.parse(row.metadata);
    const added = ratings.find(r => r.product === row.id);
    const count = p.rating.count + Number(added?.n || 0);
    const stars = Math.round(10*(p.rating.stars*p.rating.count+Number(added?.stars || 0))/Math.max(count,1))/10;
    return { id:row.id, name:row.name, description:row.description, category:row.category,
      priceCents:row.price, image:p.image, sizeChartLink:p.sizeChartLink, keywords:p.keywords,
      rating:{stars,count}, variants:variants.filter(v=>v.product===row.id).map(v=>({...v,image:photo(p,v.sku)})) };
  });
}

export async function cartView(q,user) {
  const items = await q(`SELECT c.sku,c.quantity,c.delivery,v.label,v.stock,p.id,p.name,p.price,p.metadata
    FROM cart c JOIN variants v ON v.sku=c.sku JOIN products p ON p.id=v.product
    WHERE c.uid=$1 ORDER BY c.sku`,[user.id]);
  let subtotal=0, shipping=0;
  const lines = items.map(row => {
    const option = deliveryOptions.find(o=>o.id===row.delivery);
    subtotal += row.price * row.quantity;
    shipping += option.priceCents;
    return { sku:row.sku,productId:row.id,label:row.label,name:row.name,image:photo(JSON.parse(row.metadata),row.sku),
      quantity:row.quantity,stock:row.stock,priceCents:row.price,delivery:row.delivery };
  });
  const tax = Math.round((subtotal+shipping)/10);
  return { revision:user.revision,items:lines,subtotal,shipping,tax,total:subtotal+shipping+tax };
}

export async function addLine(q,uid,sku,quantity,delivery='1') {
  integer(quantity,1,999,'quantity');
  const [variant] = await q('SELECT stock FROM variants WHERE sku=$1',[sku]);
  if (!variant) issue('This item is unavailable.',404);
  const [line] = await q('SELECT quantity FROM cart WHERE uid=$1 AND sku=$2',[uid,sku]);
  const total=(line?.quantity || 0)+quantity;
  if (total > Math.min(999,variant.stock)) issue('The selected quantity exceeds available stock.',409);
  await q('INSERT INTO cart(uid,sku,quantity,delivery) VALUES($1,$2,$3,$4) ON CONFLICT(uid,sku) DO UPDATE SET quantity=excluded.quantity',[uid,sku,total,delivery]);
}
