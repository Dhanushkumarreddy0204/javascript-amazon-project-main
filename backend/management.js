import { issue, integer, string } from './catalog.js';
import { registerInventoryCsvRoutes } from './inventory-csv.js';

function receipt(row) {
  return { ...JSON.parse(row.receipt), id:row.id, status:row.status, placedAt:row.placed };
}

export function registerAdminRoutes(route) {
  registerInventoryCsvRoutes(route);
  route('get','/orders','buyer',async({q,user})=>(await q('SELECT * FROM orders WHERE uid=$1 ORDER BY placed DESC',[user.id])).map(receipt));
  route('get','/orders/:id','buyer',async({q,user,req})=>{
    const [row]=await q('SELECT * FROM orders WHERE id=$1 AND uid=$2',[req.params.id,user.id]);
    if(!row) issue('Order not found.',404);
    return receipt(row);
  });
  route('post','/orders/:id/status','buyer',async({q,user,req,body})=>{
    const [row]=await q('UPDATE orders SET status=status WHERE id=$1 RETURNING *',[req.params.id]);
    if(!row || (row.uid!==user.id && user.role!=='admin')) issue('Order not found.',404);
    const next=body.status;
    const buyerAction=next==='Cancelled' || next==='Return requested';
    const allowed={Confirmed:['Packed','Cancelled'],Packed:['Shipped','Cancelled'],Shipped:['Delivered'],
      Delivered:['Return requested'],'Return requested':['Returned','Return declined']};
    if(!allowed[row.status]?.includes(next)) issue('This order has already changed or cannot take that action.',409);
    if(buyerAction ? row.uid!==user.id : user.role!=='admin') issue('This action is unavailable.',403);
    const data=JSON.parse(row.receipt);
    if(next==='Return requested') data.returnReason=string(body.reason,400,'return reason');
    if(next==='Cancelled' || next==='Returned') {
      for (const item of data.items) await q('UPDATE variants SET stock=stock+$1 WHERE sku=$2',[item.quantity,item.sku]);
    }
    data.history.push({status:next,at:new Date().toISOString()});
    await q('UPDATE orders SET status=$1,receipt=$2 WHERE id=$3',[next,JSON.stringify(data),row.id]);
  });
  route('post','/products/:id/reviews','buyer',async({q,user,req,body})=>{
    const stars=integer(body.stars,1,5,'rating'), review=string(body.body,1200,'review');
    const rows=await q('SELECT receipt FROM orders WHERE uid=$1 AND status IN ($2,$3,$4,$5)',[user.id,'Delivered','Return requested','Returned','Return declined']);
    if(!rows.some(row=>JSON.parse(row.receipt).items.some(i=>i.productId===req.params.id))) issue('Reviews open after delivery of your purchase.',403);
    await q('INSERT INTO reviews(uid,product,stars,body) VALUES($1,$2,$3,$4) ON CONFLICT(uid,product) DO UPDATE SET stars=excluded.stars,body=excluded.body',[user.id,req.params.id,stars,review]);
  });

  route('get','/admin/orders','admin',async({q})=>(await q('SELECT * FROM orders ORDER BY placed DESC')).map(receipt));
  route('post','/admin/products/:id','admin',async({q,req,body})=>{
    const id=req.params.id,name=string(body.name,180,'product name'),description=string(body.description,2000,'description');
    const price=integer(body.priceCents,1,10000000,'price in cents');
    if(!(await q('UPDATE products SET name=$1,description=$2,price=$3 WHERE id=$4 RETURNING id',[name,description,price,id])).length) issue('Product unavailable.',404);
    if(!Array.isArray(body.variants) || !body.variants.length) issue('Choose inventory quantities.');
    for(const v of body.variants) {
      const stock=integer(v.stock,0,1000000,'stock'),old=integer(v.previousStock,0,1000000,'original stock');
      if(!(await q('UPDATE variants SET stock=$1 WHERE sku=$2 AND product=$3 AND stock=$4 RETURNING sku',[stock,v.sku,id,old])).length) issue('Stock changed. Reload this product before saving.',409);
    }
  });
  route('get','/admin/insights','admin',async({q})=>{
    const rows=await q('SELECT status,receipt FROM orders');
    const sold=new Map();
    let revenue=0;
    for(const row of rows.filter(r=>!['Cancelled','Returned'].includes(r.status))) {
      const data=JSON.parse(row.receipt);
      revenue+=data.subtotal;
      for(const i of data.items) {
        const item=sold.get(i.productId) || {name:i.name,units:0};
        item.units+=i.quantity; sold.set(i.productId,item);
      }
    }
    return { orderCount:rows.length, merchandiseCents:revenue, bestsellers:[...sold.values()].sort((a,b)=>b.units-a.units).slice(0,10),
      lowStock:await q('SELECT p.name,v.label,v.stock FROM variants v JOIN products p ON p.id=v.product WHERE v.stock<=5 ORDER BY v.stock,p.name'),
      missedSearches:await q('SELECT term,hits FROM misses ORDER BY hits DESC,term LIMIT 10') };
  });
}
