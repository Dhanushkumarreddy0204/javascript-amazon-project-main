import { page,view,params,esc } from './shared.js';
import { loadProducts } from '../data/products.js';
import { cards,bindCards } from './catalog.js';

page(async()=>{
  const query=params.get('q')?.trim() || '';
  const products=await loadProducts(query);
  const categories=[...new Set(products.map(p=>p.category))].sort();
  view.innerHTML=`<h1>${query?'Results for “'+esc(query)+'”':'Shop the catalog'}</h1>
    <form class="filters" id="filters">
      <label>Category<select name="category"><option value="">All categories</option>${categories.map(c=>`<option>${esc(c)}</option>`).join('')}</select></label>
      <label>Maximum price ($)<input name="max" type="number" min="0" step="0.01" placeholder="Any price"></label>
      <label>Minimum rating<select name="rating"><option value="0">Any rating</option><option value="4">4 stars</option><option value="4.5">4.5 stars</option></select></label>
      <label>Sort by<select name="sort"><option value="">Featured</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="rating">Highest rated</option></select></label>
      <button type="reset" class="secondary">Reset</button></form>
    <p class="muted" id="results" role="status"></p><div class="cards"></div>`;
  const form=view.querySelector('form');
  function draw(){
    const f=new FormData(form);
    const rows=products.filter(p=>(!f.get('category') || f.get('category')===p.category)
      && (f.get('max')==='' || p.priceCents<=Math.round(Number(f.get('max'))*100)) && p.rating.stars>=Number(f.get('rating')));
    const sort=f.get('sort');
    if(sort==='low') rows.sort((a,b)=>a.priceCents-b.priceCents);
    if(sort==='high') rows.sort((a,b)=>b.priceCents-a.priceCents);
    if(sort==='rating') rows.sort((a,b)=>b.rating.stars-a.rating.stars);
    view.querySelector('#results').textContent=rows.length ? rows.length+' products' : 'No matching products. Try another search or clear your filters.';
    const grid=view.querySelector('.cards'); grid.innerHTML=cards(rows); bindCards(grid,rows);
  }
  form.addEventListener('input',draw);
  form.addEventListener('reset',()=>setTimeout(draw));
  form.onsubmit=e=>{e.preventDefault();draw();};
  draw();
});
