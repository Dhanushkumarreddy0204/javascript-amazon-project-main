import { action,badge,esc,money,productURL,user,notice } from './shared.js';
import { changeLine } from '../data/cart.js';

export function cards(products) {
  return products.map(p=>{
    const stock=p.variants.reduce((n,v)=>n+v.stock,0);
    return `<article class="card"><a class="photo" href="${productURL(p.id)}"><img loading="lazy" src="${esc(p.image)}" alt="${esc(p.name)}"></a>
      <div class="card-info"><small>${esc(p.category)}</small><h2><a href="${productURL(p.id)}">${esc(p.name)}</a></h2>
      <span class="rating">★ ${p.rating.stars} <span>(${p.rating.count})</span></span><strong class="price">${money(p.priceCents)}</strong>
      ${p.variants.length>1 && stock ? `<a class="secondary" href="${productURL(p.id)}">Choose options</a>` :
      `<div class="quick"><select aria-label="Quantity" ${stock?'':'disabled'}>${Array.from({length:Math.min(10,stock)},(_,i)=>`<option>${i+1}</option>`).join('')}</select>
      <button data-add="${esc(p.id)}" ${stock?'':'disabled'}>${stock?'Add to cart':'Sold out'}</button></div>`}</div></article>`;
  }).join('');
}
export function bindCards(container,products) {
  for(const button of container.querySelectorAll('[data-add]')) {
    action(button,'click',async()=>{
      const p=products.find(i=>i.id===button.dataset.add);
      await changeLine(user,p.variants[0],Number(button.parentElement.querySelector('select').value),'1',true);
      await badge(); notice('Added '+p.name+' to your cart.');
    });
  }
}
