// Keep browser-only receipts from the earlier demo accessible at their original origin.
export function legacyOrders() {
  const orders = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (!key?.startsWith('amazon-demo.order.')) continue;
    try {
      const receipt = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(receipt?.items) && receipt.id) orders.push(receipt);
    } catch {
      continue;
    }
  }
  return orders.sort((a, b) => String(b.placedAt).localeCompare(String(a.placedAt)));
}
