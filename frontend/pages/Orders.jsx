import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { legacyOrders } from '../receipts.js';
import { useStore } from '../store.jsx';
import { date, imageURL, money, productURL, Resource, SignInPrompt, useAction, useResource, values } from '../ui.jsx';

const loadOrders = () => api('/orders');
const orderURL = id => '/orders/' + encodeURIComponent(id);

function trackingURL(order, item, archive = false) {
  const params = { orderId: order.id, productId: item.productId };
  if (archive) params.legacy = '1';
  else params.sku = item.sku;
  return '/tracking.html?' + new URLSearchParams(params);
}

function OrderCard({ order, reload }) {
  const { changeLine, busy, setNotice } = useStore();
  const action = useAction();
  async function update(status, reason) {
    await api(orderURL(order.id) + '/status', { status, reason });
    reload();
  }
  return <section className="panel">
    <div className="orderhead">
      <div><strong>{order.status}</strong><p>{date(order.placedAt)} · {order.id}</p></div>
      <strong>{money(order.total)}</strong>
    </div>
    <p className="address">Deliver to: {order.address}</p>
    {order.items.map(item => <div className="orderitem" key={item.sku}>
      <img src={imageURL(item.image)} alt="" />
      <div>
        <Link to={productURL(item.productId)}>{item.name}</Link>
        <p>{item.label} · Qty {item.quantity} · {money(item.priceCents)} each</p>
        <Link to={trackingURL(order, item)}>Track package</Link>
        <button className="text-button" disabled={action.pending || busy} onClick={() => action.run(async () => {
          await changeLine(item, 1, '1', true);
          setNotice('Added one ' + item.name + ' to your cart.');
        })}>Buy again</button>
      </div>
    </div>)}
    {['Confirmed', 'Packed'].includes(order.status) && <button className="secondary" disabled={action.pending}
      onClick={() => window.confirm('Cancel this order and return its items to stock?') &&
        action.run(() => update('Cancelled'))}>Cancel order</button>}
    {order.status === 'Delivered' && <details><summary>Request a return</summary>
      <form className="stack" onSubmit={event => {
        const { reason } = values(event);
        action.run(() => update('Return requested', reason));
      }}>
        <label>Reason<textarea name="reason" maxLength={400} required /></label>
        <button disabled={action.pending}>Submit return request</button>
      </form>
    </details>}
  </section>;
}

function AccountOrders() {
  const resource = useResource(loadOrders);
  return <Resource resource={resource}>{orders => orders.length
    ? orders.map(order => <OrderCard key={order.id} order={order} reload={resource.reload} />)
    : <p>No account orders yet. <Link to="/amazon.html">Browse products</Link></p>}</Resource>;
}

export function Orders() {
  const { user } = useStore();
  const archive = legacyOrders();
  return <><h1>Your orders</h1>
    {user ? <AccountOrders key={user.id} /> : <SignInPrompt>Sign in to see your account orders.</SignInPrompt>}
    {archive.length > 0 && <details className="panel"><summary>Previous demo receipts on this device</summary>
      {archive.map(receipt => <section key={receipt.id}>
        <h3>{date(receipt.placedAt)} · {money(receipt.totalCents)}</h3>
        {receipt.items.map((item, index) => <p key={index}>{item.name} · Qty {item.quantity} ·{' '}
          <Link to={trackingURL(receipt, item, true)}>Tracking</Link></p>)}
      </section>)}</details>}
  </>;
}

function Package({ id, productId, sku }) {
  const load = useCallback(() => api(orderURL(id)), [id]);
  const resource = useResource(load, 15_000);
  return <Resource resource={resource}>{order => {
    const item = order.items.find(item => sku ? item.sku === sku : item.productId === productId);
    if (!item) return <p>This package could not be found.</p>;
    return <div className="panel">
      <div className="orderitem"><img src={imageURL(item.image)} alt="" />
        <div><h2>{item.name}</h2><p>{item.label} · Qty {item.quantity}</p><strong>{order.status}</strong></div>
      </div>
      {['Confirmed', 'Packed', 'Shipped'].includes(order.status) && <p>Estimated arrival: {date(item.arrivesAt)}</p>}
      <ol className="timeline">{order.history.map(entry => <li key={entry.status}>
        <strong>{entry.status}</strong>{' '}<time dateTime={entry.at}>{new Date(entry.at).toLocaleString()}</time>
      </li>)}</ol>
    </div>;
  }}</Resource>;
}

export function Tracking() {
  const { user } = useStore();
  const [params] = useSearchParams();
  const id = params.get('orderId');
  const productId = params.get('productId');
  const sku = params.get('sku');
  const previous = (params.has('legacy') || !sku) && legacyOrders().find(order => order.id === id);
  const item = previous && previous.items.find(row => row.productId === productId);
  return <><Link to="/orders.html">← Orders</Link><h1>{previous ? 'Previous demo shipment' : 'Track package'}</h1>
    {previous ? item ? <div className="panel"><h2>{item.name}</h2><p>Original estimated arrival: {date(item.arrivesAt)}</p></div>
      : <p>This package could not be found.</p>
      : !user ? <SignInPrompt>Sign in to track your package.</SignInPrompt>
      : id && (sku || productId) ? <Package key={user.id} id={id} productId={productId} sku={sku} />
      : <p>Choose a package from your order history.</p>}
  </>;
}
