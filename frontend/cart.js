import { getDeliveryOption } from '../data/deliveryOptions.js';
import { api } from './api.js';

function revision() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
}

export function guestCart() {
  let data;
  try {
    data = JSON.parse(sessionStorage.getItem('cart'));
  } catch {
    return { id: revision(), items: [] };
  }

  const rows = Array.isArray(data) ? data : data?.items;
  if (!Array.isArray(rows)) return { id: revision(), items: [] };
  const items = rows.filter(row => typeof (row?.sku || row?.productId) === 'string' &&
    Number.isInteger(row.quantity) && row.quantity > 0).map(row => ({
    sku: row.sku || row.productId,
    quantity: Math.min(999, row.quantity),
    delivery: getDeliveryOption(row.delivery || row.deliveryOptionsId).id
  }));
  const cart = { id: data.id || revision(), items };
  if (!data.id) sessionStorage.setItem('cart', JSON.stringify(cart));
  return cart;
}

export async function mergeGuest() {
  const guest = guestCart();
  if (!guest.items.length) return false;
  const response = await api('/cart/merge', guest);
  sessionStorage.removeItem('cart');
  return response.adjusted;
}

export function changeGuestLine(variant, quantity, delivery, add) {
  const guest = guestCart();
  const existing = guest.items.find(item => item.sku === variant.sku);
  const nextQuantity = quantity + (add ? existing?.quantity || 0 : 0);
  if (nextQuantity > Math.min(variant.stock, 999)) throw new Error('This quantity exceeds available stock.');
  const items = guest.items.filter(item => item.sku !== variant.sku);
  if (nextQuantity) items.push({
    sku: variant.sku,
    quantity: nextQuantity,
    delivery: add && existing ? existing.delivery : delivery
  });
  sessionStorage.setItem('cart', JSON.stringify({ id: revision(), items }));
  return { items };
}

export function guestQuote(products, cart) {
  const items = [];
  const rows = new Map(cart.items.map(item => [item.sku, item]));
  for (const product of products) {
    for (const variant of product.variants) {
      const row = rows.get(variant.sku);
      if (row) items.push({
        ...row, name: product.name, image: variant.image, stock: variant.stock,
        label: variant.label, productId: product.id, priceCents: product.priceCents
      });
    }
  }
  const subtotal = items.reduce((total, item) => total + item.quantity * item.priceCents, 0);
  const shipping = items.reduce((total, item) => total + getDeliveryOption(item.delivery).priceCents, 0);
  const tax = Math.round((subtotal + shipping) / 10);
  return { items, subtotal, shipping, tax, total: subtotal + shipping + tax };
}
