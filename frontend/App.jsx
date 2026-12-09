import { useEffect } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from './store.jsx';
import { Account } from './pages/Account.jsx';
import { Catalog, Product, Wishlist } from './pages/Products.jsx';
import { Checkout } from './pages/Checkout.jsx';
import { Orders, Tracking } from './pages/Orders.jsx';
import { Admin } from './pages/Admin.jsx';

const pageTitles = {
  '/product.html': 'Product details', '/checkout.html': 'Checkout', '/orders.html': 'Your orders',
  '/tracking.html': 'Package tracking', '/account.html': 'Your account', '/admin.html': 'Store management',
  '/wishlist.html': 'Wishlist'
};

function Header() {
  const { user, cart } = useStore();
  const { search } = useLocation();
  const navigate = useNavigate();
  const query = new URLSearchParams(search).get('q') || '';
  function searchCatalog(event) {
    event.preventDefault();
    const term = new FormData(event.currentTarget).get('q').trim();
    navigate('/amazon.html' + (term ? '?' + new URLSearchParams({ q: term }) : ''));
  }
  return <header id="header"><nav aria-label="Store">
    <Link className="brand" to="/amazon.html" aria-label="Store home">
      <img src="/images/amazon-logo-white.png" alt="Amazon Store" />
    </Link>
    <form key={query} action="/amazon.html" role="search" onSubmit={searchCatalog}>
      <input type="search" name="q" placeholder="Search the store" aria-label="Search products" defaultValue={query} />
      <button aria-label="Search"><img src="/images/icons/search-icon.png" alt="" /></button>
    </form>
    <div className="navlinks">
      <NavLink to="/account.html">{user ? 'Account' : 'Sign in'}</NavLink>
      <NavLink to="/wishlist.html">Wishlist</NavLink>
      <NavLink to="/orders.html">Orders</NavLink>
      {user?.role === 'admin' && <NavLink to="/admin.html">Admin</NavLink>}
      <NavLink to="/checkout.html">Cart <b id="count">{cart.items.reduce((sum, item) => sum + item.quantity, 0)}</b></NavLink>
    </div>
  </nav></header>;
}

export function App() {
  const { loading, error, initialize, notice, setNotice } = useStore();
  const { pathname, search } = useLocation();
  useEffect(() => {
    document.title = (pageTitles[pathname] || 'Shop') + ' | Amazon Store';
    window.scrollTo(0, 0);
  }, [pathname, search]);
  return <>
    <Header />
    <main id="main">
      {notice && <div id="notice" role="status">
        {notice}<button type="button" className="text-button" aria-label="Dismiss message" onClick={() => setNotice('')}>Dismiss</button>
      </div>}
      {loading ? <p role="status">Loading store…</p> : error ?
        <div className="panel"><p role="alert">{error}</p><button onClick={initialize}>Try again</button></div> :
        <Routes>
          <Route path="/" element={<Catalog />} />
          <Route path="/amazon.html" element={<Catalog />} />
          <Route path="/product.html" element={<Product />} />
          <Route path="/checkout.html" element={<Checkout />} />
          <Route path="/orders.html" element={<Orders />} />
          <Route path="/tracking.html" element={<Tracking />} />
          <Route path="/account.html" element={<Account />} />
          <Route path="/wishlist.html" element={<Wishlist />} />
          <Route path="/admin.html" element={<Admin />} />
          <Route path="*" element={<Link to="/amazon.html">Browse products</Link>} />
        </Routes>}
    </main>
  </>;
}
