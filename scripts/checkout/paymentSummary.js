import { money } from '../shared.js';
export function totals(cart) {
  return `<dl>${[['Items',cart.subtotal],['Shipping',cart.shipping],['Estimated tax (10%)',cart.tax],['Order total',cart.total]]
    .map(([label,cents])=>`<div><dt>${label}</dt><dd>${money(cents)}</dd></div>`).join('')}</dl>`;
}
