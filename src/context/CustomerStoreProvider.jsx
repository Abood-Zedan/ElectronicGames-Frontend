import { useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext.js';
import { StoreContext } from './StoreContext.js';
import { usePublicCatalog } from './PublicCatalogContext.js';
import { customerShoppingService } from '../services/customerShoppingService.js';
import { adaptCart, adaptWishlist } from '../adapters/shoppingAdapter.js';
import { mergeGuest, readGuest } from '../utils/guestMerge.js';
import { productStock } from '../utils/bundles.js';

export default function CustomerStoreProvider({ children, service = customerShoppingService }) {
  const { user, signal } = useAuth();
  const { lookup } = usePublicCatalog();
  const [resources, setResources] = useState({
    cart: { raw: null, loading: true, error: '', issues: [] },
    wishlist: { raw: null, loading: true, error: '', issues: [] },
  });
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const active = useRef(false);
  const initialized = useRef(null);
  useEffect(() => {
    active.current = true;
    // Each protected GET validates its own domain before merging. Reuse promises
    // during StrictMode; the journal and shared Web Lock still guard all merges.
    if (!initialized.current) initialized.current = Object.fromEntries(['cart', 'wishlist'].map(domain => [domain, (async () => {
      const adapter = domain === 'cart' ? adaptCart : adaptWishlist;
      const get = () => domain === 'cart' ? service.getCart({ signal }) : service.getWishlist({ signal });
      adapter(await get());
      const guest = readGuest(localStorage);
      const hasGuestItems = domain === 'cart' ? Object.keys(guest.cart).length : guest.wishlist.length;
      const issues = window.navigator.locks
        ? await window.navigator.locks.request('electronicgames.guest-merge', { signal }, () => mergeGuest({ storage: localStorage, accountId: user.id, service, signal, domains: [domain] }))
        : hasGuestItems ? [`${domain}: Automatic guest merge requires browser locking support. Your saved items were retained; no merge was sent.`] : [];
      try {
        const raw = await get();
        adapter(raw);
        return { raw, loading: false, error: '', issues };
      } catch (cause) {
        return { raw: null, loading: false, error: cause.message, issues };
      }
    })() ]));
    for (const domain of ['cart', 'wishlist']) {
      initialized.current[domain].then(result => {
        if (active.current) setResources(previous => ({ ...previous, [domain]: result }));
      }).catch(cause => {
        if (active.current) setResources(previous => ({ ...previous, [domain]: { ...previous[domain], loading: false, error: cause.message,
          issues: [`${domain}: Account items could not be verified. Saved guest data was retained; no merge was sent.`] } }));
      });
    }
    return () => { active.current = false; };
  }, [service, signal, user.id]);

  let state = { cart: {}, wishlist: [], cartLines: [], wishlistItems: [], cartTotal: 0 };
  const errors = { cart: resources.cart.error, wishlist: resources.wishlist.error };
  for (const domain of ['cart', 'wishlist']) if (resources[domain].raw) {
    try { state = { ...state, ...(domain === 'cart' ? adaptCart : adaptWishlist)(resources[domain].raw, { products: lookup.products }) }; }
    catch (cause) { errors[domain] = cause.message; }
  }
  function maximum(item) {
    if (resources.cart.loading || busy || errors.cart) return 0;
    if (item.isAvailable === false || item.isInStock === false) return 0;
    if (item.type === 'bundle') return item.available === false ? 0 : item.availableQuantity;
    const product = lookup.products.find(product => product.id === item.id);
    return Math.min(100, productStock(product));
  }
  async function refresh(domain) {
    try {
      const raw = await (domain === 'cart' ? service.getCart({ signal }) : service.getWishlist({ signal }));
      (domain === 'cart' ? adaptCart : adaptWishlist)(raw);
      if (active.current) setResources(previous => ({ ...previous, [domain]: { ...previous[domain], raw, loading: false, error: '' } }));
    } catch (cause) {
      if (active.current) setResources(previous => ({ ...previous, [domain]: { ...previous[domain], loading: false, error: cause.message } }));
      throw cause;
    }
  }
  async function mutate(domain, operation) {
    if (lock.current || resources[domain].loading || errors[domain]) throw new Error('Your account shopping data is not ready.');
    lock.current = true;
    setBusy(true);
    try {
      await operation();
      await refresh(domain);
    } catch (cause) {
      if (active.current) {
        setNotice(cause.outcomeUnknown ? 'The change could not be confirmed. Refresh your account before trying again.' : cause.message);
        // A lost mutation response must not silently re-enable additive purchases.
        if (cause.outcomeUnknown) setResources(previous => ({ ...previous, [domain]: { ...previous[domain], error: 'The last change needs review. Reload account data before another change.' } }));
      }
      throw cause;
    } finally { lock.current = false; if (active.current) setBusy(false); }
  }
  const keyFor = item => item.type === 'bundle' ? 'bundle:' + item.id : String(item.id);
  const addToCart = item => mutate('cart', () => service.add(item, { signal }));
  async function toggleWish(item) {
    try { await mutate('wishlist', () => service.wish(item, state.wishlist.includes(item.type === 'bundle' ? keyFor(item) : item.id), { signal })); }
    catch { /* The shared status message exposes the failure. */ }
  }
  function dispatch(action) {
    const item = [...state.cartLines, ...state.wishlistItems].find(item => String(item.key) === String(action.id));
    if (!item) return;
    if (action.type === 'wish') return toggleWish(item);
    if (action.type === 'quantity') return mutate('cart', () => service.quantity(item, action.quantity, { signal })).catch(() => {});
  }
  return <StoreContext.Provider value={{ ...state, dispatch, addToCart, toggleWish, notify: setNotice,
    acknowledgeBundle: item => mutate('cart', () => service.acknowledgeBundle(item, { signal })),
    refreshCart: () => refresh('cart'),
    getMaximumQuantity: maximum, getAvailableQuantity: item => Math.max(0, maximum(item) - (state.cart[keyFor(item)] || 0)),
    orderItems: state.cartLines.map(item => ({ quantity: item.quantity, unitPrice: item.price })),
    cartLoading: resources.cart.loading, wishlistLoading: resources.wishlist.loading,
    cartError: errors.cart, wishlistError: errors.wishlist,
    cartMergeIssues: resources.cart.issues, wishlistMergeIssues: resources.wishlist.issues,
    shoppingLoading: resources.cart.loading || resources.wishlist.loading,
    shoppingError: [errors.cart && `Cart: ${errors.cart}`, errors.wishlist && `Wishlist: ${errors.wishlist}`].filter(Boolean).join(' '),
    shoppingIssues: [...resources.cart.issues, ...resources.wishlist.issues], shoppingBusy: busy,
    // Explicit reloads are GET-only; never replay a pending/partial merge.
    refreshShopping: () => Promise.allSettled(['cart', 'wishlist'].map(refresh)) }}>
    {children}
    <div className={`toast ${notice ? 'visible' : ''}`} role="status" aria-live="polite">{notice}</div>
  </StoreContext.Provider>;
}
