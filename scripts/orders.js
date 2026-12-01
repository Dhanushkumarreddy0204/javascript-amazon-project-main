import { page,view,user,action,esc,money,date,badge,notice,productURL,signInPrompt } from './shared.js';
import { api } from './api.js';
import { legacyOrders } from '../data/orders.js';
import { changeLine } from '../data/cart.js';

page(async function render(){
  const orders=user?await api('/orders'):[];
  const legacy=legacyOrders();
  view.innerHTML='<h1>Your orders</h1>'+(user?'':signInPrompt('Sign in to see your account orders.'));
  if(user && !orders.length) view.innerHTML+='<p>No account orders yet. <a href="amazon.html">Browse products</a></p>';
  for(const order of orders){
    const block=document.createElement('section');block.className='panel';
    block.innerHTML=`<div class="orderhead"><div><strong>${esc(order.status)}</strong><p>${date(order.placedAt)} · ${esc(order.id)}</p></div><strong>${money(order.total)}</strong></div>
    <p class="address">Deliver to: ${esc(order.address)}</p>
    ${order.items.map((i,n)=>`<div class="orderitem"><img src="${esc(i.image)}" alt=""><div><a href="${productURL(i.productId)}">${esc(i.name)}</a>
      <p>${esc(i.label)} · Qty ${i.quantity} · ${money(i.priceCents)} each</p>
      <a href="tracking.html?${new URLSearchParams({orderId:order.id,productId:i.productId,sku:i.sku})}">Track package</a>
      <button class="text-button" data-buy="${n}">Buy again</button></div></div>`).join('')}
    ${['Confirmed','Packed'].includes(order.status)?'<button class="secondary cancel">Cancel order</button>':''}
    ${order.status==='Delivered'?'<details><summary>Request a return</summary><form class="stack"><label>Reason<textarea name="reason" maxlength="400" required></textarea></label><button>Submit return request</button></form></details>':''}`;
    for(const b of block.querySelectorAll('[data-buy]'))action(b,'click',async()=>{const item=order.items[Number(b.dataset.buy)];await changeLine(user,item,1,'1',true);await badge();notice('Added one '+item.name+' to your cart.');});
    action(block.querySelector('.cancel'),'click',async()=>{if(!confirm('Cancel this order and return its items to stock?'))return;await api('/orders/'+order.id+'/status',{status:'Cancelled'});await render();});
    action(block.querySelector('form'),'submit',async e=>{await api('/orders/'+order.id+'/status',{status:'Return requested',reason:e.target.elements.reason.value});await render();});
    view.append(block);
  }
  if(legacy.length){
    const archive=document.createElement('details');archive.className='panel';
    archive.innerHTML='<summary>Previous demo receipts on this device</summary>'+legacy.map(o=>`<section><h3>${date(o.placedAt)} · ${money(o.totalCents)}</h3>
      ${o.items.map(i=>`<p>${esc(i.name)} · Qty ${esc(i.quantity)} · <a href="tracking.html?${new URLSearchParams({orderId:o.id,productId:i.productId,legacy:'1'})}">Tracking</a></p>`).join('')}</section>`).join('');
    view.append(archive);
  }
});
