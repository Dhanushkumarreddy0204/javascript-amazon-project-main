import { api } from './api.js';
import { page,view,user,esc,action,params } from './shared.js';

function returnTo(){
  const dest=new URL(params.get('next') || 'amazon.html',location.href);
  return dest.origin===location.origin && /^\/(amazon|product|checkout|orders|tracking|wishlist|account|admin)\.html$/.test(dest.pathname) ? dest.pathname+dest.search : 'amazon.html';
}
page(async function render(){
  if(!user){
    view.innerHTML='<h1>Your account</h1><div class="twocol">'+['login','signup'].map(mode=>`<form id="${mode}" class="panel stack">
      <h2>${mode==='login'?'Sign in':'Create an account'}</h2>
      ${mode==='signup'?'<label>Name<input name="name" autocomplete="name" required maxlength="80"></label>':''}
      <label>Email<input type="email" name="email" autocomplete="email" maxlength="254" required></label>
      <label>Password<input type="password" name="password" autocomplete="${mode==='login'?'current-password':'new-password'}"
        minlength="${mode==='login'?1:8}" maxlength="256" required></label><button>${mode==='login'?'Sign in':'Create account'}</button></form>`).join('')+'</div>';
    for(const form of view.querySelectorAll('form')) action(form,'submit',async()=>{await api('/'+form.id,Object.fromEntries(new FormData(form)));location.assign(returnTo());});
    return;
  }
  const addresses=await api('/addresses');
  view.innerHTML=`<h1>Your account</h1><div class="twocol"><section class="panel"><h2>${esc(user.name)}</h2><p>${esc(user.email)}</p>
    <p><a href="orders.html">Order history</a> · <a href="wishlist.html">Wishlist</a>${user.role==='admin'?' · <a href="admin.html">Manage store</a>':''}</p>
    <button id="logout" class="secondary">Sign out</button></section>
    <section class="panel"><h2>Delivery addresses</h2>${addresses.map(a=>'<p class="address">'+esc(a.address)+'</p>').join('') || '<p>No saved addresses yet.</p>'}
    <form class="stack" id="address"><label>New delivery address<textarea name="address" placeholder="Recipient, street, city, postal code and country" maxlength="480" required></textarea></label><button>Save address</button></form></section></div>`;
  action(view.querySelector('#logout'),'click',async()=>{await api('/logout',{});location.assign('amazon.html');});
  action(view.querySelector('#address'),'submit',async e=>{await api('/addresses',Object.fromEntries(new FormData(e.target)));await render();});
});
