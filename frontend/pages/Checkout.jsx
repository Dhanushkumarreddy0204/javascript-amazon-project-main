import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { loadProducts } from '../api.js';
import { guestQuote } from '../cart.js';
import { useStore } from '../store.jsx';
import { date, imageURL, money, Resource, useAccountURL, useAction, useResource, values } from '../ui.jsx';
import { deliveryDate, deliveryOptions } from '../../data/deliveryOptions.js';
import { AddressForm, loadAddresses } from './Account.jsx';

function CartRow({ item }) {
  const { busy, changeLine } = useStore();
  const { pending, run } = useAction();
  function update(quantity, delivery) {
    run(() => changeLine(item, quantity, delivery));
  }
  return <article className="cartrow panel">
    <img src={imageURL(item.image)} alt="" />
    <div>
      <h2>{item.name}</h2><small>{item.label}</small>
      <p>{money(item.priceCents)} × {item.quantity} = <strong>{money(item.priceCents * item.quantity)}</strong></p>
      {item.quantity > item.stock && <p role="status">Only {item.stock} available. Update the quantity or remove this item.</p>}
      <form className="inline" onSubmit={event => {
        const { quantity } = values(event);
        update(Number(quantity), item.delivery);
      }}>
        <label>Quantity<input name="quantity" type="number" min="0" max={Math.min(999, item.stock)}
          defaultValue={item.quantity} step="1" required /></label>
        <button className="secondary" disabled={busy || pending}>Update</button>
        <button type="button" className="text-button" disabled={busy || pending}
          onClick={() => update(0, item.delivery)}>Delete</button>
      </form>
      <label>Delivery<select name="shipping" value={item.delivery} disabled={busy || pending || item.quantity > item.stock}
        onChange={event => update(item.quantity, event.target.value)}>
        {deliveryOptions.map(option => <option key={option.id} value={option.id}>
          {date(deliveryDate(option))} · {option.priceCents ? money(option.priceCents) : 'Free'}
        </option>)}
      </select></label>
    </div>
  </article>;
}

function Payment({ cart, children }) {
  const rows = [['Items', cart.subtotal], ['Shipping', cart.shipping], ['Estimated tax (10%)', cart.tax], ['Order total', cart.total]];

  if (!cart.items.length) return <section className="panel"><h2>Your cart is empty</h2><Link to="/amazon.html">Browse products</Link></section>;
  return <div className="checkout-layout">
    <section aria-label="Cart items">{cart.items.map(item =>
      <CartRow key={item.sku + ':' + item.quantity} item={item} />)}</section>
    <aside className="panel"><h2>Order summary</h2>
      <dl>{rows.map(([label, cents]) => <div key={label}><dt>{label}</dt><dd>{money(cents)}</dd></div>)}</dl>
      {children}
    </aside>
  </div>;
}

function DeliveryPayment({ addresses, reloadAddresses, available }) {
  const { busy, placeOrder } = useStore();
  const action = useAction();
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState('');
  const chosen = addresses.some(address => address.id === selectedId) ? selectedId : addresses[0]?.id || '';

  function submit(event) {
    const fields = values(event);
    action.run(async () => {
      await placeOrder(fields);
      navigate('/orders.html');
    });
  }

  return <>
    <form id="place" className="stack" onSubmit={submit}>
      <label>Delivery address<select name="addressId" value={chosen}
        onChange={event => setSelectedId(event.target.value)} required>
        <option value="" disabled>Choose an address</option>
        {addresses.map(address => <option key={address.id} value={address.id}>{address.address}</option>)}
      </select></label>
      <label>Payment<select name="payment"><option value="demo">Demo payment · no charge</option></select></label>
      <button disabled={busy || action.pending || !chosen || !available}>Place your order</button>
    </form>
    <details open={!addresses.length}>
      <summary>Add a delivery address</summary>
      <AddressForm label="Recipient and full address" onSave={address => {
        setSelectedId(address.id);
        reloadAddresses();
      }} />
    </details>
  </>;
}

function SignedInCheckout() {
  const { cart, refreshCart } = useStore();
  const quote = useResource(refreshCart);
  const addresses = useResource(loadAddresses);

  return <Resource resource={quote}>{() => <Payment cart={cart}>
    <Resource resource={addresses}>{saved => <DeliveryPayment addresses={saved}
      reloadAddresses={addresses.reload} available={cart.items.every(item => item.quantity <= item.stock)} />}</Resource>
  </Payment>}</Resource>;
}

function GuestCheckout() {
  const { cart } = useStore();
  const account = useAccountURL();
  const products = useResource(loadProducts);
  if (!cart.items.length) return <Payment cart={cart} />;
  return <Resource resource={products}>{catalog =>
    <Payment cart={guestQuote(catalog, cart)}><Link className="primary" to={account}>Sign in to check out</Link></Payment>
  }</Resource>;
}

export function Checkout() {
  const { user } = useStore();
  return <><h1>Checkout</h1>{user ? <SignedInCheckout key={user.id} /> : <GuestCheckout />}</>;
}
