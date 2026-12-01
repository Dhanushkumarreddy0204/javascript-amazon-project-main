import { api } from './api.js';
import { loadProducts } from '../data/products.js';
import { page,view,user,esc,money,date,action,notice,signInPrompt,params } from './shared.js';

page(async function render(){
  if(!user){view.innerHTML=signInPrompt('Sign in with a store administrator account.');return;}
  if(user.role!=='admin'){view.innerHTML='<h1>Store management</h1><p>Administrator access required.</p>';return;}
  view.innerHTML=`<h1>Store management</h1><div class="tabs"><a href="?tab=insights">Insights</a><a href="?tab=inventory">Inventory</a><a href="?tab=orders">Fulfillment</a></div><div id="work"></div>`;
  const work=view.querySelector('#work');
  const tab=params.get('tab') || 'insights';
  if(tab==='inventory') {
    const products=await loadProducts();
    work.innerHTML=`<section class="panel"><h2>Inventory</h2><label>Product<select id="pick">${products.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label><div id="editor"></div></section>`;
    const pick=work.querySelector('#pick');
    function edit(){
      const p=products.find(p=>p.id===pick.value);
      const editor=work.querySelector('#editor');
      editor.innerHTML=`<form class="stack"><label>Name<input name="name" value="${esc(p.name)}" required maxlength="180"></label>
        <label>Description<textarea name="description" required maxlength="2000">${esc(p.description)}</textarea></label>
        <label>Price ($)<input name="price" type="number" step=".01" min=".01" max="100000" required value="${(p.priceCents/100).toFixed(2)}"></label>
        <fieldset><legend>Units available</legend>${p.variants.map((v,i)=>`<label>${esc(v.label)}<input type="number" name="stock${i}" min="0" step="1" max="1000000" required value="${v.stock}"></label>`).join('')}</fieldset><button>Save product</button></form>`;
      action(editor.querySelector('form'),'submit',async e=>{
        const f=new FormData(e.target);
        const changes={name:f.get('name'),description:f.get('description'),priceCents:Math.round(Number(f.get('price'))*100),
          variants:p.variants.map((v,i)=>({sku:v.sku,previousStock:v.stock,stock:Number(f.get('stock'+i))}))};
        await api('/admin/products/'+p.id,changes);
        p.name=changes.name;p.description=changes.description;p.priceCents=changes.priceCents;
        p.variants.forEach((v,i)=>v.stock=changes.variants[i].stock);
        pick.selectedOptions[0].textContent=p.name;edit();notice('Product and stock saved.');
      });
    }
    pick.onchange=edit;edit();return;
  }
  if(tab==='orders') {
    const orders=await api('/admin/orders');
    work.innerHTML='<h2>Fulfillment</h2>'+(orders.length?'':'<p>New orders will appear here.</p>');
    const transitions={Confirmed:['Packed'],Packed:['Shipped'],Shipped:['Delivered'],'Return requested':['Returned','Return declined']};
    for(const o of orders){
      const el=document.createElement('section');el.className='panel';
      el.innerHTML=`<div class="orderhead"><strong>${esc(o.status)}</strong><strong>${money(o.total)}</strong></div>
        <p>${date(o.placedAt)} · ${esc(o.id)}</p><p class="address">${esc(o.address)}</p>
        ${o.items.map(i=>`<p>${i.quantity} × ${esc(i.name)} · ${esc(i.label)}</p>`).join('')}
        ${o.returnReason?'<p>Return reason: '+esc(o.returnReason)+'</p>':''}
        ${(transitions[o.status] || []).map(s=>`<button data-status="${s}">${s==='Returned'?'Receive return and restock':s==='Return declined'?'Decline return':'Mark '+s.toLowerCase()}</button>`).join(' ')}`;
      for(const b of el.querySelectorAll('button'))action(b,'click',async()=>{await api('/orders/'+o.id+'/status',{status:b.dataset.status});await render();});
      work.append(el);
    }
    return;
  }
  const data=await api('/admin/insights');
  function table(title,headers,rows,empty){
    return `<section class="panel"><h2>${title}</h2>${rows.length?`<table><thead><tr>${headers.map(h=>'<th>'+h+'</th>').join('')}</tr></thead>
      <tbody>${rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')}</tbody></table>`:'<p>'+empty+'</p>'}</section>`;
  }
  work.innerHTML=`<div class="metrics"><div><small>Orders placed</small><strong>${data.orderCount}</strong></div>
    <div><small>Net merchandise ordered</small><strong>${money(data.merchandiseCents)}</strong></div>
    <div><small>Variants at 5 units or less</small><strong>${data.lowStock.length}</strong></div></div>
    ${table('Best-selling products',['Product','Units'],data.bestsellers.map(r=>[r.name,r.units]),'Sales appear after the first purchase.')}
    ${table('Low stock',['Product','Option','Units left'],data.lowStock.map(r=>[r.name,r.label,r.stock]),'All variants have more than five units.')}
    ${table('Searches with no matches',['Search','Count'],data.missedSearches.map(r=>[r.term,r.hits]),'No unsuccessful searches recorded.')}`;
});
