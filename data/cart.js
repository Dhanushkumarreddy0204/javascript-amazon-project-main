import { api } from '../scripts/api.js';
import { getDeliveryOption } from './deliveryOptions.js';

function revision() { return Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'); }
export function guestCart() {
  let data;
  try { data=JSON.parse(sessionStorage.getItem('cart')); } catch { data=null; }
  const rows=Array.isArray(data) ? data : data?.items;
  if(!Array.isArray(rows)) return {id:revision(),items:[]};
  const cart={id:data.id || revision(),items:rows.filter(i=>i && typeof (i.sku || i.productId)==='string' && Number.isInteger(i.quantity) && i.quantity>0)
    .map(i=>({sku:i.sku || i.productId,quantity:Math.min(999,i.quantity),delivery:getDeliveryOption(i.delivery || i.deliveryOptionsId).id}))};
  if(!data.id) sessionStorage.setItem('cart',JSON.stringify(cart));
  return cart;
}

export async function mergeGuest() {
  const guest=guestCart();
  if(!guest.items.length) return false;
  const response=await api('/cart/merge',guest);
  sessionStorage.removeItem('cart');
  return response.adjusted;
}

export async function changeLine(user,variant,quantity,delivery='1',add=false) {
  if(!Number.isInteger(quantity) || quantity<0 || quantity>999) throw new Error('Enter a whole quantity between 0 and 999.');
  if(user) return api('/cart',{sku:variant.sku,quantity,delivery,mode:add?'add':'set'});
  const guest=guestCart(), existing=guest.items.find(i=>i.sku===variant.sku);
  const next=quantity+(add ? existing?.quantity || 0 : 0);
  if(next>Math.min(variant.stock,999)) throw new Error('This quantity exceeds available stock.');
  guest.items=guest.items.filter(i=>i.sku!==variant.sku);
  if(next) guest.items.push({sku:variant.sku,quantity:next,delivery:add && existing ? existing.delivery : delivery});
  sessionStorage.setItem('cart',JSON.stringify({id:revision(),items:guest.items}));
}

export function guestQuote(products) {
  const items=[];
  const guestRows=new Map(guestCart().items.map(i=>[i.sku,i]));
  for(const p of products) for(const v of p.variants) {
    const row=guestRows.get(v.sku);
    if(row) items.push({...row,name:p.name,image:v.image,stock:v.stock,label:v.label,productId:p.id,priceCents:p.priceCents});
  }
  const subtotal=items.reduce((n,i)=>n+i.quantity*i.priceCents,0);
  const shipping=items.reduce((n,i)=>n+getDeliveryOption(i.delivery).priceCents,0);
  const tax=Math.round((subtotal+shipping)/10);
  return {items,subtotal,shipping,tax,total:subtotal+shipping+tax};
}
