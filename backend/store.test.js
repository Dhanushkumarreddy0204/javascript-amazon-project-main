import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { openStore } from './db.js';
import { createApp } from './server.js';

test('buyer, inventory, fulfillment and after-sales share a consistent store',async t=>{
  const store=await openStore({url:process.env.TEST_DATABASE_URL || '',file:':memory:'});
  const server=createApp(store).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{await new Promise(done=>server.close(done));await store.close();});
  const base='http://127.0.0.1:'+server.address().port;
  function client(){
    let cookie='';
    return async(path,body,status=200)=>{
      const res=await fetch(base+'/api'+path,{method:body===undefined?'GET':'POST',
        headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(body)});
      if(res.headers.get('set-cookie')) cookie=res.headers.get('set-cookie').split(';')[0];
      const result=await res.json();
      assert.equal(res.status,status,path+' '+JSON.stringify(result));return result;
    };
  }
  const a=client(),b=client(),admin=client(),secondDevice=client();
  const profile=name=>({name,email:name+'@store.test',password:'test-password-123'});
  const products=await a('/products');
  assert.equal(products.length,42);
  const p=products.find(p=>p.name.includes('Athletic Cotton Socks'));
  const sku=p.variants[0].sku;
  const shirt=products.find(p=>p.variants.length>1);
  assert.ok(shirt.variants.length>1);
  assert.ok(products.some(p=>new Set(p.variants.map(v=>v.image)).size>1));
  await a('/admin/orders',undefined,401);
  await a('/signup',profile('alice'));
  await b('/signup',profile('bob'));
  await admin('/signup',profile('admin'));
  await a('/admin/insights',undefined,403);
  await store.transaction(q=>q("UPDATE users SET role='admin' WHERE email=$1",['admin@store.test']));
  await a('/products/'+p.id+'/reviews',{stars:5,body:'Great'},403);
  await a('/wishlist',{product:p.id,saved:true});assert.deepEqual(await a('/wishlist'),[p.id]);
  const guest={id:'guest-revision',items:[{sku,quantity:2,delivery:'1'}]};
  await a('/cart/merge',guest);await a('/cart/merge',guest);
  await secondDevice('/login',profile('alice'));
  let cart=await secondDevice('/cart');assert.equal(cart.total,2398);assert.equal(cart.items[0].quantity,2);
  const addr=await a('/addresses',{address:'Alice, 1 Test Road'});
  const addrB=await b('/addresses',{address:'Bob, 2 Test Road'});
  const place=(c,addressId)=>({revision:c.revision,total:c.total,payment:'demo',addressId});
  await a('/orders',place(cart,addrB.id),400);
  await a('/orders',{...place(cart,addr.id),total:1},409);
  const [order,retry]=await Promise.all([a('/orders',place(cart,addr.id)),secondDevice('/orders',place(cart,addr.id))]);
  assert.equal(order.id,retry.id);
  assert.equal((await a('/cart')).items.length,0);
  assert.equal((await secondDevice('/orders')).length,1);
  await b('/orders/'+order.id,undefined,404);
  await b('/orders/'+order.id+'/status',{status:'Cancelled'},404);
  await a('/orders/'+order.id+'/status',{status:'Shipped'},409);
  await a('/orders/'+order.id+'/status',{status:'Packed'},403);
  const status=(c,id,s,reason)=>c('/orders/'+id+'/status',{status:s,reason});
  await status(admin,order.id,'Packed');await status(admin,order.id,'Shipped');
  await a('/orders/'+order.id+'/status',{status:'Cancelled'},409);
  await status(admin,order.id,'Delivered');
  await a('/products/'+p.id+'/reviews',{stars:4,body:'Fits well.'});
  assert.equal((await b('/products/'+p.id+'/reviews'))[0].stars,4);
  await status(a,order.id,'Return requested','Wrong size');
  await status(admin,order.id,'Returned');
  assert.equal((await a('/products')).find(i=>i.id===p.id).variants[0].stock,p.variants[0].stock);
  const edits={name:p.name,description:'Soft everyday socks.',priceCents:p.priceCents,variants:[{sku,previousStock:12,stock:1}]};
  await admin('/admin/products/'+p.id,edits);
  await admin('/admin/products/'+p.id,edits,409);
  for(const c of [a,b])await c('/cart',{mode:'add',sku,quantity:1});
  cart=await a('/cart');const otherCart=await b('/cart');
  const results=await Promise.allSettled([a('/orders',place(cart,addr.id)),b('/orders',place(otherCart,addrB.id))]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.match(results.find(r=>r.status==='rejected').reason.message,/insufficient stock/);
  const winner=results[0].status==='fulfilled'?a:b;
  const winnerId=results.find(r=>r.status==='fulfilled').value.id;
  assert.equal((await a('/products')).find(i=>i.id===p.id).variants[0].stock,0);
  assert.deepEqual(await a('/products?q=nonexistent-item-123'),[]);
  const insights=await admin('/admin/insights');assert.equal(insights.bestsellers[0].units,1);assert.equal(insights.lowStock[0].stock,0);assert.equal(insights.missedSearches[0].term,'nonexistent-item-123');
  await status(winner,winnerId,'Cancelled');await winner('/orders/'+winnerId+'/status',{status:'Cancelled'},409);
  assert.equal((await a('/products')).find(i=>i.id===p.id).variants[0].stock,1);
  await a('/logout',{});await a('/orders',undefined,401);
  for(const page of ['amazon','account','product','wishlist','checkout','orders','tracking','admin']){
    assert.equal((await fetch(base+'/'+page+'.html')).status,200);
  }
  assert.equal((await fetch(base+'/backend/db.js')).status,404);
});
