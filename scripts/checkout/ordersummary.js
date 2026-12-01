import { esc,money } from '../shared.js';
import { deliveryOptions,deliveryDate,formatDate } from '../../data/deliveryOptions.js';

export function itemRows(cart) {
  return cart.items.map((i,index)=>`<article class="cartrow panel" data-line="${index}">
    <img src="${esc(i.image)}" alt=""><div><h2>${esc(i.name)}</h2><small>${esc(i.label)}</small>
    <p>${money(i.priceCents)} × ${i.quantity} = <strong>${money(i.priceCents*i.quantity)}</strong></p>
    <form class="inline"><label>Quantity<input name="quantity" type="number" min="0" max="${Math.min(999,i.stock)}" value="${i.quantity}" step="1" required></label>
    <button class="secondary">Update</button><button type="button" class="text-button remove">Delete</button></form>
    <label>Delivery<select name="shipping">${deliveryOptions.map(o=>`<option value="${o.id}" ${o.id===i.delivery?'selected':''}>
    ${formatDate(deliveryDate(o))} · ${o.priceCents?money(o.priceCents):'Free'}</option>`).join('')}</select></label></div></article>`).join('');
}
