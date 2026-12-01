import { api } from './api.js';
import { guestCart, mergeGuest } from '../data/cart.js';
import { formatCurrency } from './utils/money.js';

export const view=document.querySelector('#view');
export const params=new URLSearchParams(location.search);
export let user=null;
export const money=cents=>'$'+formatCurrency(cents);
export const esc=value=>String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const productURL=id=>'product.html?id='+encodeURIComponent(id);
export const date=value=>new Date(value).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
export function accountURL() { return 'account.html?next='+encodeURIComponent(location.pathname+location.search); }
export function notice(message) {
  const el=document.querySelector('#notice'); el.textContent=message; el.hidden=!message;
}
export function signInPrompt(message) {
  return `<section class="panel"><p>${esc(message)}</p><a class="primary" href="${esc(accountURL())}">Sign in</a></section>`;
}
export async function badge() {
  const rows=user ? (await api('/cart')).items : guestCart().items;
  document.querySelector('#count').textContent=rows.reduce((n,i)=>n+i.quantity,0);
}
export function action(element,event,fn) {
  element?.addEventListener(event,async e=>{
    e.preventDefault();
    const button=element.matches('button') ? element : e.submitter;
    if(button) button.disabled=true;
    try {notice('');await fn(e);} catch(err) {notice(err.message);}
    finally {if(button?.isConnected) button.disabled=false;}
  });
}

export async function page(render) {
  try {
    ({user}=await api('/me'));
    let adjusted=false;
    if(user) adjusted=await mergeGuest();
    document.querySelector('#header').innerHTML=`<nav>
      <a class="brand" href="amazon.html" aria-label="Amazon store home"><img src="images/amazon-logo-white.png" alt="Amazon"></a>
      <form action="amazon.html" role="search"><input type="search" name="q" placeholder="Search the store" aria-label="Search products" value="${esc(params.get('q'))}"><button aria-label="Search"><img src="images/icons/search-icon.png" alt=""></button></form>
      <div class="navlinks"><a href="account.html">${user?'Account':'Sign in'}</a><a href="wishlist.html">Wishlist</a><a href="orders.html">Orders</a>
      ${user?.role==='admin'?'<a href="admin.html">Admin</a>':''}<a href="checkout.html">Cart <b id="count">0</b></a></div></nav>`;
    await badge();
    await render();
    if(adjusted) notice('Your cart was merged. Quantities were adjusted to available stock.');
  } catch(err) {view.textContent='';notice(err.message);}
  finally {view.removeAttribute('aria-busy');}
}
window.addEventListener('pageshow',e=>{if(e.persisted) location.reload();});
