import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useStore } from './store.jsx';

export const money = cents => '$' + (cents / 100).toFixed(2);
export const productURL = id => '/product.html?id=' + encodeURIComponent(id);
export const imageURL = path => '/' + path.replace(/^\/+/, '');
export const date = value => new Date(value).toLocaleDateString(undefined, {
  day: 'numeric', month: 'short', year: 'numeric'
});

const routes = ['amazon', 'product', 'checkout', 'orders', 'tracking', 'account', 'admin', 'wishlist'];
export function returnTo(next) {
  if (!next) return '/amazon.html';
  try {
    const target = new URL(next, location.origin);
    if (target.origin === location.origin &&
      (target.pathname === '/' || routes.some(route => target.pathname === '/' + route + '.html'))) {
      return target.pathname + target.search + target.hash;
    }
  } catch {
    // Invalid return destinations go to the catalog.
  }
  return '/amazon.html';
}

export function useAccountURL() {
  const { pathname, search } = useLocation();
  return '/account.html?next=' + encodeURIComponent(pathname + search);
}

export function SignInPrompt({ children, label = 'Sign in' }) {
  const target = useAccountURL();
  return <section className="panel"><p>{children}</p><Link className="primary" to={target}>{label}</Link></section>;
}

export function useAction() {
  const { setNotice } = useStore();
  const [pending, setPending] = useState(false);
  const locked = useRef(false);
  async function run(work) {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    setNotice('');
    try {
      await work();
    } catch (error) {
      setNotice(error.message);
    } finally {
      locked.current = false;
      setPending(false);
    }
  }
  return { pending, run };
}

export function useResource(load, pollInterval) {
  const [state, setState] = useState({});
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    let pending = false;
    async function fetchData() {
      if (pending) return;
      pending = true;
      try {
        const data = await load();
        if (active) setState({ load, data });
      } catch (err) {
        if (active) setState(previous => ({ load, error: err.message, data: previous.load === load ? previous.data : undefined }));
      } finally {
        pending = false;
      }
    }
    fetchData();
    const timer = pollInterval && setInterval(() => {
      if (!document.hidden) fetchData();
    }, pollInterval);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [load, version, pollInterval]);
  return {
    ...(state.load === load ? state : {}),
    reload: () => setVersion(value => value + 1)
  };
}

export function Resource({ resource, children }) {
  if (!resource.data) return resource.error
    ? <div className="panel"><p role="alert">{resource.error}</p><button onClick={resource.reload}>Try again</button></div>
    : <p role="status">Loading…</p>;
  return <>{resource.error && <p role="alert">{resource.error}</p>}{children(resource.data)}</>;
}

export function values(event) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
}
