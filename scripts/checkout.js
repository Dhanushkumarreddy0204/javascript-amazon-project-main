import { api } from './api.js';
import { page,view,user,esc,action,badge,notice,accountURL } from './shared.js';
import { changeLine,guestQuote } from '../data/cart.js';
import { loadProducts } from '../data/products.js';
import { itemRows } from './checkout/ordersummary.js';
import { totals } from './checkout/paymentSummary.js';

let selectedAddress;
page(async function render(){
  const [cart,addresses]=await Promise.all([user?api('/cart'):loadProducts().then(guestQuote),user?api('/addresses'):[]]);
  view.innerHTML='<h1>Checkout</h1>';
  if(!cart.items.length){view.innerHTML+='<section class="panel"><h2>Your cart is empty</h2><a href="amazon.html">Browse products</a></section>';return;}
  view.innerHTML+=`<div class="checkout-layout"><section>${itemRows(cart)}</section><aside class="panel"><h2>Order summary</h2>${totals(cart)}
    ${user?`<form id="place" class="stack"><label>Delivery address<select name="addressId" required><option value="">Choose an address</option>
      ${addresses.map(a=>`<option value="${esc(a.id)}" ${a.id===(selectedAddress || addresses[0]?.id)?'selected':''}>${esc(a.address)}</option>`).join('')}</select></label>
      <label>Payment<select name="payment"><option value="demo">Demo payment · no charge</option></select></label><button ${addresses.length?'':'disabled'}>Place your order</button></form>
      <details ${addresses.length?'':'open'}><summary>Add a delivery address</summary><form id="new-address" class="stack">
      <label>Recipient and full address<textarea name="address" maxlength="480" required></textarea></label><button class="secondary">Save address</button></form></details>`:
      `<a class="primary" href="${esc(accountURL())}">Sign in to check out</a>`}</aside></div>`;
  for(const row of view.querySelectorAll('[data-line]')){
    const i=cart.items[Number(row.dataset.line)];
    async function save(qty,shipping){await changeLine(user,i,qty,shipping);await badge();await render();}
    const form=row.querySelector('form');
    action(form,'submit',()=>save(Number(form.elements.quantity.value),i.delivery));
    action(row.querySelector('.remove'),'click',()=>save(0,i.delivery));
    action(row.querySelector('[name=shipping]'),'change',e=>save(i.quantity,e.target.value));
  }
  action(view.querySelector('#new-address'),'submit',async e=>{const a=await api('/addresses',Object.fromEntries(new FormData(e.target)));selectedAddress=a.id;await render();});
  action(view.querySelector('#place'),'submit',async e=>{
    const form=Object.fromEntries(new FormData(e.target));
    try {await api('/orders',{...form,revision:cart.revision,total:cart.total});location.assign('orders.html');}
    catch(err){if(err.status===409) await render();notice(err.message);}
  });
});
