import { page,view,user,params,esc,date,signInPrompt,notice } from './shared.js';
import { api } from './api.js';
import { legacyOrders } from '../data/orders.js';

page(async()=>{
  const id=params.get('orderId'),pid=params.get('productId'),sku=params.get('sku');
  const old=legacyOrders().find(o=>o.id===id);
  if(old && (params.has('legacy') || !sku)){
    const i=old.items.find(i=>i.productId===pid);
    if(!i)throw new Error('This package could not be found.');
    view.innerHTML=`<a href="orders.html">← Orders</a><h1>Previous demo shipment</h1><div class="panel"><h2>${esc(i.name)}</h2><p>Original estimated arrival: ${date(i.arrivesAt)}</p></div>`;return;
  }
  if(!user){view.innerHTML=signInPrompt('Sign in to track your package.');return;}
  async function refresh(){
    const o=await api('/orders/'+encodeURIComponent(id));
    const i=o.items.find(i=>sku?i.sku===sku:i.productId===pid);
    if(!i)throw new Error('This package could not be found.');
    view.innerHTML=`<a href="orders.html">← Orders</a><h1>Track package</h1><div class="panel"><div class="orderitem"><img src="${esc(i.image)}" alt="">
      <div><h2>${esc(i.name)}</h2><p>${esc(i.label)} · Qty ${i.quantity}</p><strong>${esc(o.status)}</strong></div></div>
      ${['Confirmed','Packed','Shipped'].includes(o.status)?'<p>Estimated arrival: '+date(i.arrivesAt)+'</p>':''}
      <ol class="timeline">${o.history.map(h=>`<li><strong>${esc(h.status)}</strong> <time>${esc(new Date(h.at).toLocaleString())}</time></li>`).join('')}</ol></div>`;
  }
  await refresh();
  const timer=setInterval(()=>{if(!document.hidden)refresh().catch(err=>notice(err.message));},15000);
  window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
});
