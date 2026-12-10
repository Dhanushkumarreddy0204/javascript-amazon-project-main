import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, loadProducts } from '../api.js';
import { useStore } from '../store.jsx';
import { date, money, Resource, SignInPrompt, useAction, useResource, values } from '../ui.jsx';

function InventoryEditor({ product, reload }) {
  const action = useAction();
  const { setNotice } = useStore();

  function submit(event) {
    const fields = values(event);
    action.run(async () => {
      await api('/admin/products/' + encodeURIComponent(product.id), {
        name: fields.name,
        description: fields.description,
        priceCents: Math.round(Number(fields.price) * 100),
        variants: product.variants.map(variant => ({
          sku: variant.sku, previousStock: variant.stock, stock: Number(fields[variant.sku])
        }))
      });
      reload();
      setNotice('Product and stock saved.');
    });
  }

  return <form className="stack" onSubmit={submit}>
    <label>Name<input name="name" defaultValue={product.name} maxLength={180} required /></label>
    <label>Description<textarea name="description" defaultValue={product.description} maxLength={2000} required /></label>
    <label>Price ($)<input name="price" type="number" min=".01" max="100000" step=".01"
      defaultValue={(product.priceCents / 100).toFixed(2)} required /></label>
    <fieldset><legend>Units available</legend>{product.variants.map(variant => <label key={variant.sku}>
      {variant.label}<input name={variant.sku} type="number" min="0" max="1000000" step="1" defaultValue={variant.stock} required />
    </label>)}</fieldset>
    <button disabled={action.pending}>Save product</button>
  </form>;
}

function InventoryCsv({ reload }) {
  const action = useAction();
  const { setNotice } = useStore();

  function download() {
    action.run(async () => {
      const { csv } = await api('/admin/inventory/export');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'inventory.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  function submit(event) {
    const form = event.currentTarget;
    const { inventory } = values(event);
    action.run(async () => {
      if (!inventory.size || inventory.size > 32 * 1024) throw new Error('Choose an inventory CSV under 32 KB.');
      const { updated } = await api('/admin/inventory/import', { csv: await inventory.text() });
      form.reset();
      reload();
      setNotice(updated ? `Updated ${updated} ${updated === 1 ? 'variant' : 'variants'}.` : 'Inventory was already up to date.');
    });
  }

  return <details>
    <summary>Import or export CSV</summary>
    <p>Export the inventory, edit only the stock column, and upload the file to apply the changes.</p>
    <button type="button" className="secondary" disabled={action.pending} onClick={download}>Export inventory CSV</button>
    <form className="stack" onSubmit={submit}>
      <label>Inventory CSV<input type="file" name="inventory" accept=".csv,text/csv" required /></label>
      <button disabled={action.pending}>Import inventory CSV</button>
    </form>
  </details>;
}

function Inventory() {
  const resource = useResource(loadProducts);
  const [id, setId] = useState('');
  return <section className="panel"><h2>Inventory</h2>
    <InventoryCsv reload={resource.reload} />
    <Resource resource={resource}>{products => {
      const product = products.find(product => product.id === id) ?? products[0];
      if (!product) return <p>No products available.</p>;
      const editorKey = JSON.stringify([product.id, product.name, product.description, product.priceCents,
        product.variants.map(variant => variant.stock)]);
      return <>
        <label>Product<select value={product.id} onChange={event => setId(event.target.value)}>
          {products.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select></label>
        <InventoryEditor key={editorKey} product={product} reload={resource.reload} />
        <button type="button" className="text-button" onClick={resource.reload}>Reload stock</button>
      </>;
    }}</Resource>
  </section>;
}

const transitions = {
  Confirmed: { Packed: 'Mark packed' },
  Packed: { Shipped: 'Mark shipped' },
  Shipped: { Delivered: 'Mark delivered' },
  'Return requested': { Returned: 'Receive return and restock', 'Return declined': 'Decline return' }
};
const loadFulfillment = () => api('/admin/orders');

function FulfillmentCard({ order, reload }) {
  const action = useAction();
  return <section className="panel">
    <div className="orderhead"><strong>{order.status}</strong><strong>{money(order.total)}</strong></div>
    <p>{date(order.placedAt)} · {order.id}</p><p className="address">{order.address}</p>
    {order.items.map(item => <p key={item.sku}>{item.quantity} × {item.name} · {item.label}</p>)}
    {order.returnReason && <p>Return reason: {order.returnReason}</p>}
    {Object.entries(transitions[order.status] || {}).map(([status, label]) =>
      <button key={status} disabled={action.pending} onClick={() => action.run(async () => {
        await api('/orders/' + encodeURIComponent(order.id) + '/status', { status });
        reload();
      })}>{label}</button>)}
  </section>;
}

function Fulfillment() {
  const resource = useResource(loadFulfillment);
  return <><h2>Fulfillment</h2><Resource resource={resource}>{orders => orders.length
    ? orders.map(order => <FulfillmentCard key={order.id + ':' + order.status} order={order} reload={resource.reload} />)
    : <p>New orders will appear here.</p>}</Resource></>;
}

function InsightsTable({ title, headers, rows, empty }) {
  return <section className="panel"><h2>{title}</h2>{rows.length ? <table>
    <thead><tr>{headers.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={index}>
      {row.map((value, column) => <td key={headers[column]}>{value}</td>)}
    </tr>)}</tbody>
  </table> : <p>{empty}</p>}</section>;
}

const loadInsights = () => api('/admin/insights');

function Insights() {
  const resource = useResource(loadInsights);
  return <Resource resource={resource}>{data => <>
    <div className="metrics">
      <div><small>Orders placed</small><strong>{data.orderCount}</strong></div>
      <div><small>Net merchandise ordered</small><strong>{money(data.merchandiseCents)}</strong></div>
      <div><small>Variants at 5 units or less</small><strong>{data.lowStock.length}</strong></div>
    </div>
    <InsightsTable title="Best-selling products" headers={['Product', 'Units']}
      rows={data.bestsellers.map(row => [row.name, row.units])} empty="Sales appear after the first purchase." />
    <InsightsTable title="Low stock" headers={['Product', 'Option', 'Units left']}
      rows={data.lowStock.map(row => [row.name, row.label, row.stock])} empty="All variants have more than five units." />
    <InsightsTable title="Searches with no matches" headers={['Search', 'Count']}
      rows={data.missedSearches.map(row => [row.term, row.hits])} empty="No unsuccessful searches recorded." />
  </>}</Resource>;
}

export function Admin() {
  const { user } = useStore();
  const [params] = useSearchParams();
  const tab = params.get('tab') || 'insights';
  return <><h1>Store management</h1>
    {!user ? <SignInPrompt>Sign in with a store administrator account.</SignInPrompt> :
      user.role !== 'admin' ? <p>Administrator access required.</p> : <>
        <div className="tabs" aria-label="Management sections">
          <Link to="?tab=insights" aria-current={tab === 'insights' ? 'page' : undefined}>Insights</Link>
          <Link to="?tab=inventory" aria-current={tab === 'inventory' ? 'page' : undefined}>Inventory</Link>
          <Link to="?tab=orders" aria-current={tab === 'orders' ? 'page' : undefined}>Fulfillment</Link>
        </div>
        {tab === 'inventory' ? <Inventory /> : tab === 'orders' ? <Fulfillment /> : <Insights />}
      </>}
  </>;
}
