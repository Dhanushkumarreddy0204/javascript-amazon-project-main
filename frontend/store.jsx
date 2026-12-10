import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { changeGuestLine, guestCart, mergeGuest } from './cart.js';

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [user, setUser] = useState(null);
  const [cart, setCart] = useState({ items: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(null);

  const exclusive = useCallback(async work => {
    if (lock.current) throw new Error('Please wait for the current store action to finish.');
    const operation = Promise.resolve().then(work);
    lock.current = operation;
    setBusy(true);
    try {
      return await operation;
    } finally {
      lock.current = null;
      setBusy(false);
    }
  }, []);

  async function refreshSession() {
    const { user: account } = await api('/me');
    const adjusted = account ? await mergeGuest() : false;
    const currentCart = account ? await api('/cart') : guestCart();
    setUser(account);
    setCart(currentCart);
    if (adjusted) setNotice('Your cart was merged. Quantities were adjusted to available stock.');
  }

  async function initialize() {
    setError('');
    setLoading(true);
    try {
      await refreshSession();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    initialize();
    function expire() {
      setUser(null);
      setCart(guestCart());
      setNotice('Your session ended. Sign in to continue.');
    }
    function restore(event) {
      if (event.persisted && !lock.current) initialize();
    }
    window.addEventListener('store-session-expired', expire);
    window.addEventListener('pageshow', restore);
    return () => {
      window.removeEventListener('store-session-expired', expire);
      window.removeEventListener('pageshow', restore);
    };
  }, []);

  function signIn(mode, fields) {
    return exclusive(async () => {
      await api('/' + mode, fields);
      try {
        await refreshSession();
      } catch (err) {
        // The cookie may already be set. Retry session recovery before accepting another login.
        setError(err.message);
        throw err;
      }
    });
  }

  function signOut() {
    return exclusive(async () => {
      await api('/logout', {});
      setUser(null);
      setCart(guestCart());
    });
  }

  function changeLine(variant, quantity, delivery = '1', add = false) {
    return exclusive(async () => {
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > 999) {
        throw new Error('Enter a whole quantity between 0 and 999.');
      }
      const nextCart = user
        ? await api('/cart', { sku: variant.sku, quantity, delivery, mode: add ? 'add' : 'set' })
        : changeGuestLine(variant, quantity, delivery, add);
      setCart(nextCart);
    });
  }

  function placeOrder(fields) {
    return exclusive(async () => {
      try {
        const order = await api('/orders', { ...fields, revision: cart.revision, total: cart.total });
        setCart({ items: [] });
        return order;
      } catch (err) {
        if (err.status === 409) {
          const current = await api('/cart');
          setCart(current);
        }
        throw err;
      }
    });
  }

  const refreshCart = useCallback(async () => {
    while (lock.current) {
      // The action that owns the lock reports its own failure.
      await lock.current.catch(() => {});
    }
    return exclusive(async () => {
      const current = await api('/cart');
      setCart(current);
      return current;
    });
  }, [exclusive]);

  return <StoreContext.Provider value={{
    user, cart, loading, error, initialize, notice, setNotice, busy, signIn, signOut, changeLine, placeOrder, refreshCart
  }}>{children}</StoreContext.Provider>;
}

export function useStore() {
  return useContext(StoreContext);
}
