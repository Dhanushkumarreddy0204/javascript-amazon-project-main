import { page,view,params,esc,money,user,action,badge,notice,accountURL } from './shared.js';
import { changeLine } from '../data/cart.js';
import { loadProducts } from '../data/products.js';
import { api } from './api.js';

page(async function render(){
  const id=params.get('id');
  const p=(await loadProducts()).find(p=>p.id===id);
  if(!p) {view.innerHTML='<h1>Product unavailable</h1><a href="amazon.html">Browse products</a>';return;}
  const [reviews,wishlist]=await Promise.all([api('/products/'+p.id+'/reviews'),user?api('/wishlist'):[]]);
  const saved=wishlist.includes(id);
  document.title=p.name+' | Amazon Store';
  view.innerHTML=`<a href="amazon.html">← Catalog</a><div class="detail panel">
    <div class="detail-photo"><img src="${esc(p.image)}" alt="${esc(p.name)}"></div><div>
    <small>${esc(p.category)}</small><h1>${esc(p.name)}</h1><p class="rating">★ ${p.rating.stars} · ${p.rating.count} ratings</p>
    <strong class="price">${money(p.priceCents)}</strong><p>${esc(p.description)}</p>
    <form id="buy" class="stack"><label>Option<select name="sku">${p.variants.map(v=>`<option value="${esc(v.sku)}">${esc(v.label)}</option>`).join('')}</select></label>
    ${p.sizeChartLink?`<a href="${esc(p.sizeChartLink)}" target="_blank" rel="noopener">View size chart</a>`:''}
    <span id="stock"></span><label>Quantity<input name="quantity" type="number" min="1" step="1" value="1" required></label>
    <button>Add to cart</button></form><button class="secondary" id="wish">${saved?'Remove from wishlist':'Save to wishlist'}</button></div></div>
    <section class="panel"><h2>Customer reviews</h2>${reviews.map(r=>`<article class="review"><strong>${esc(r.name)}</strong> · ${r.stars}/5 · Verified purchase<p>${esc(r.body)}</p></article>`).join('') || '<p>No written reviews yet.</p>'}
    ${user?`<details><summary>Review your delivered purchase</summary><form id="review" class="stack"><label>Stars<select name="stars">${[5,4,3,2,1].map(n=>'<option>'+n+'</option>').join('')}</select></label><label>Review<textarea name="body" maxlength="1200" required></textarea></label><button>Save review</button></form></details>`:''}</section>`;
  const form=view.querySelector('#buy');
  const variant=()=>p.variants.find(v=>v.sku===form.elements.sku.value);
  const first=p.variants.find(v=>v.stock>0); if(first) form.elements.sku.value=first.sku;
  function stock(){
    const option=variant(),n=option.stock;
    form.elements.quantity.max=Math.min(n,999);
    form.querySelector('button').disabled=!n;
    view.querySelector('.detail-photo img').src=option.image;
    view.querySelector('#stock').textContent=n?n+' available':'Sold out';
  }
  form.elements.sku.onchange=stock;stock();
  action(form,'submit',async()=>{await changeLine(user,variant(),Number(form.elements.quantity.value),'1',true);await badge();notice('Added to your cart.');});
  action(view.querySelector('#wish'),'click',async()=>{if(!user){location.assign(accountURL());return;} await api('/wishlist',{product:id,saved:!saved});await render();});
  action(view.querySelector('#review'),'submit',async e=>{const f=new FormData(e.target);await api('/products/'+id+'/reviews',{stars:Number(f.get('stars')),body:f.get('body')});await render();notice('Your review is saved.');});
});
