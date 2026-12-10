import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, loadProducts } from '../api.js';
import { useStore } from '../store.jsx';
import { imageURL, money, productURL, Resource, SignInPrompt, useAccountURL, useAction, useResource, values } from '../ui.jsx';

const defaultFilters = { category: '', max: '', rating: '0', sort: '' };

function ProductCard({ product, remove }) {
  const { changeLine, setNotice, busy } = useStore();
  const action = useAction();
  const variant = product.variants[0];
  const inStock = product.variants.some(option => option.stock > 0);
  const url = productURL(product.id);
  function add(event) {
    const { quantity } = values(event);
    action.run(async () => {
      await changeLine(variant, Number(quantity), '1', true);
      setNotice('Added ' + product.name + ' to your cart.');
    });
  }

  return <article className="card">
    <Link className="photo" to={url}><img loading="lazy" src={imageURL(product.image)} alt={product.name} /></Link>
    <div className="card-info">
      <small>{product.category}</small>
      <h2><Link to={url}>{product.name}</Link></h2>
      <span className="rating">★ {product.rating.stars} <span>({product.rating.count})</span></span>
      <strong className="price">{money(product.priceCents)}</strong>
      {!inStock ? <button disabled>Sold out</button> : product.variants.length > 1 ?
        <Link className="secondary" to={url}>Choose options</Link> :
        <form className="quick" onSubmit={add}>
          <select name="quantity" aria-label={'Quantity for ' + product.name}>
            {Array.from({ length: Math.min(10, variant.stock) }, (_, index) => <option key={index + 1}>{index + 1}</option>)}
          </select>
          <button disabled={busy || action.pending}>Add to cart</button>
        </form>}
      {remove && <button className="text-button" disabled={action.pending} onClick={() => action.run(remove)}>Remove</button>}
    </div>
  </article>;
}

function CatalogResults({ products }) {
  const [filters, setFilters] = useState(defaultFilters);
  const categories = [...new Set(products.map(product => product.category))].sort();
  const filtered = products.filter(product => (!filters.category || filters.category === product.category) &&
    (filters.max === '' || product.priceCents <= Math.round(Number(filters.max) * 100)) &&
    product.rating.stars >= Number(filters.rating));
  if (filters.sort === 'low') filtered.sort((a, b) => a.priceCents - b.priceCents);
  if (filters.sort === 'high') filtered.sort((a, b) => b.priceCents - a.priceCents);
  if (filters.sort === 'rating') filtered.sort((a, b) => b.rating.stars - a.rating.stars);
  function change(event) {
    const { name, value } = event.currentTarget;
    setFilters(previous => ({ ...previous, [name]: value }));
  }

  return <>
    <form className="filters" onSubmit={event => event.preventDefault()} onReset={() => setFilters(defaultFilters)}>
      <label>Category<select name="category" value={filters.category} onChange={change}>
        <option value="">All categories</option>{categories.map(category => <option key={category}>{category}</option>)}
      </select></label>
      <label>Maximum price ($)<input name="max" type="number" min="0" step=".01" placeholder="Any price"
        value={filters.max} onChange={change} /></label>
      <label>Minimum rating<select name="rating" value={filters.rating} onChange={change}>
        <option value="0">Any rating</option><option value="4">4 stars</option><option value="4.5">4.5 stars</option>
      </select></label>
      <label>Sort by<select name="sort" value={filters.sort} onChange={change}>
        <option value="">Featured</option><option value="low">Price: low to high</option>
        <option value="high">Price: high to low</option><option value="rating">Highest rated</option>
      </select></label>
      <button type="reset" className="secondary">Reset</button>
    </form>
    <p className="muted" role="status">{filtered.length ? `${filtered.length} ${filtered.length === 1 ? 'product' : 'products'}` :
      'No matching products. Try another search or clear your filters.'}</p>
    <div className="cards">{filtered.map(product => <ProductCard key={product.id} product={product} />)}</div>
  </>;
}

export function Catalog() {
  const [params] = useSearchParams();
  const query = params.get('q')?.trim() || '';
  const load = useCallback(() => loadProducts(query), [query]);
  const resource = useResource(load);
  return <><h1>{query ? 'Results for “' + query + '”' : 'Shop the catalog'}</h1>
    <Resource resource={resource}>{products => <CatalogResults key={query} products={products} />}</Resource>
  </>;
}

function Reviews({ product, reviews, reload }) {
  const { user, setNotice } = useStore();
  const action = useAction();
  function submit(event) {
    const { stars, body } = values(event);
    action.run(async () => {
      await api('/products/' + encodeURIComponent(product.id) + '/reviews', { stars: Number(stars), body });
      reload();
      setNotice('Your review is saved.');
    });
  }

  return <section className="panel"><h2>Customer reviews</h2>
    {reviews.length ? reviews.map((review, index) => <article className="review" key={index}>
      <strong>{review.name}</strong> · {review.stars}/5 · Verified purchase<p>{review.body}</p></article>) : <p>No written reviews yet.</p>}
    {user && <details><summary>Review your delivered purchase</summary>
      <form id="review" className="stack" onSubmit={submit}>
        <label>Stars<select name="stars">{[5, 4, 3, 2, 1].map(stars => <option key={stars}>{stars}</option>)}</select></label>
        <label>Review<textarea name="body" maxLength={1200} required /></label>
        <button disabled={action.pending}>Save review</button>
      </form>
    </details>}
  </section>;
}

function ProductDetails({ product, reviews, saved, reload }) {
  const { user, changeLine, setNotice, busy } = useStore();
  const navigate = useNavigate();
  const account = useAccountURL();
  const [sku, setSku] = useState(() => (product.variants.find(option => option.stock > 0) ?? product.variants[0]).sku);
  const purchase = useAction();
  const wishlist = useAction();
  const variant = product.variants.find(option => option.sku === sku) ?? product.variants[0];

  useEffect(() => {
    document.title = product.name + ' | Amazon Store';
  }, [product.name]);

  function add(event) {
    const { quantity } = values(event);
    purchase.run(async () => {
      await changeLine(variant, Number(quantity), '1', true);
      setNotice('Added to your cart.');
    });
  }
  function toggleWishlist() {
    if (!user) {
      navigate(account);
      return;
    }
    wishlist.run(async () => {
      await api('/wishlist', { product: product.id, saved: !saved });
      reload();
    });
  }

  return <>
    <Link to="/amazon.html">← Catalog</Link>
    <div className="detail panel">
      <div className="detail-photo"><img src={imageURL(variant.image || product.image)} alt={product.name} /></div>
      <div>
        <small>{product.category}</small><h1>{product.name}</h1>
        <p className="rating">★ {product.rating.stars} · {product.rating.count} ratings</p>
        <strong className="price">{money(product.priceCents)}</strong><p>{product.description}</p>
        <form id="buy" className="stack" onSubmit={add}>
          <label>Option<select name="sku" value={sku} onChange={event => setSku(event.target.value)}>
            {product.variants.map(option => <option key={option.sku} value={option.sku}>{option.label}</option>)}
          </select></label>
          {product.sizeChartLink && <a href={imageURL(product.sizeChartLink)} target="_blank" rel="noopener">View size chart</a>}
          <span>{variant.stock ? variant.stock + ' available' : 'Sold out'}</span>
          <label>Quantity<input key={sku} name="quantity" type="number" min="1" max={Math.min(999, variant.stock)}
            defaultValue="1" step="1" required disabled={!variant.stock} /></label>
          <button disabled={!variant.stock || busy || purchase.pending}>Add to cart</button>
        </form>
        <button id="wish" className="secondary" disabled={wishlist.pending} onClick={toggleWishlist}>
          {saved ? 'Remove from wishlist' : 'Save to wishlist'}
        </button>
      </div>
    </div>
    <Reviews product={product} reviews={reviews} reload={reload} />
  </>;
}

export function Product() {
  const { user } = useStore();
  const [params] = useSearchParams();
  const id = params.get('id');
  const userId = user?.id;
  const load = useCallback(async () => {
    const product = (await loadProducts()).find(item => item.id === id);
    if (!product) return {};
    const [reviews, wishlist] = await Promise.all([
      api('/products/' + encodeURIComponent(id) + '/reviews'), userId ? api('/wishlist') : []
    ]);
    return { product, reviews, saved: wishlist.includes(id) };
  }, [id, userId]);
  const resource = useResource(load);
  return <Resource resource={resource}>{result => result.product
    ? <ProductDetails key={id} {...result} reload={resource.reload} />
    : <><h1>Product unavailable</h1><Link to="/amazon.html">Browse products</Link></>}</Resource>;
}

function SavedProducts() {
  const load = useCallback(async () => {
    const [products, ids] = await Promise.all([loadProducts(), api('/wishlist')]);
    return products.filter(product => ids.includes(product.id));
  }, []);
  const resource = useResource(load);

  return <Resource resource={resource}>{products => products.length ?
    <div className="cards">{products.map(product => <ProductCard key={product.id} product={product} remove={async () => {
      await api('/wishlist', { product: product.id, saved: false });
      resource.reload();
    }} />)}</div> :
    <><p>Your wishlist is empty. Save a product from its details page.</p><Link to="/amazon.html">Browse products</Link></>}</Resource>;
}

export function Wishlist() {
  const { user } = useStore();
  return <><h1>Your wishlist</h1>{user
    ? <SavedProducts key={user.id} /> : <SignInPrompt>Sign in to see your saved products.</SignInPrompt>}</>;
}
