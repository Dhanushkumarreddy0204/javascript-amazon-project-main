import { page,view,user,signInPrompt,action } from './shared.js';
import { api } from './api.js';
import { loadProducts } from '../data/products.js';
import { cards,bindCards } from './catalog.js';
page(async function render(){
  if(!user){view.innerHTML=signInPrompt('Sign in to see your saved products.');return;}
  const [all,ids]=await Promise.all([loadProducts(),api('/wishlist')]);
  const rows=all.filter(p=>ids.includes(p.id));
  view.innerHTML='<h1>Your wishlist</h1>'+(rows.length?'<div class="cards"></div>':'<p>Your wishlist is empty. Save a product from its details page.</p><a href="amazon.html">Browse products</a>');
  const grid=view.querySelector('.cards');if(!grid)return;
  grid.innerHTML=cards(rows);bindCards(grid,rows);
  grid.querySelectorAll('article').forEach((card,i)=>{
    const remove=document.createElement('button');remove.className='text-button';remove.textContent='Remove';
    card.querySelector('.card-info').append(remove);
    action(remove,'click',async()=>{await api('/wishlist',{product:rows[i].id,saved:false});await render();});
  });
});
