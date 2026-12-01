// Browser-only receipts from the earlier demo remain accessible on the original device.
export function legacyOrders() {
  const orders=[];
  for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);
    if(!key?.startsWith('amazon-demo.order.')) continue;
    try {
      const row=JSON.parse(localStorage.getItem(key));
      if(Array.isArray(row?.items) && row.id) orders.push(row);
    } catch { continue; }
  }
  return orders.sort((a,b)=>String(b.placedAt).localeCompare(String(a.placedAt)));
}
